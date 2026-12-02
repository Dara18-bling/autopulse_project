import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Invoice } from '../billing/entities/invoice.entity';
import { Payment } from '../billing/entities/payment.entity';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  AppointmentStatus,
  PaymentStatus,
  ReminderStatus,
  UserRole,
} from '../common/enums/autopulse.enums';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { MaintenanceReminder } from '../vehicle-maintenance/entities/maintenance-reminder.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,
    @InjectRepository(Technician)
    private readonly technicianRepository: Repository<Technician>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(MaintenanceReminder)
    private readonly reminderRepository: Repository<MaintenanceReminder>,
    @InjectRepository(AppointmentItem)
    private readonly appointmentItemRepository: Repository<AppointmentItem>,
  ) {}

  async getSummary(currentUser: AuthenticatedUser, salesPeriod = 'year') {
    if (currentUser.role === UserRole.CUSTOMER) {
      const [vehiclesCount, appointmentsCount, pendingAppts, unpaidInvoices, activeReminders] =
        await Promise.all([
          this.vehicleRepository.count({
            where: { ownerUserId: currentUser.userId },
          }),
          this.appointmentRepository.count({
            where: { customerUserId: currentUser.userId },
          }),
          this.appointmentRepository.count({
            where: {
              customerUserId: currentUser.userId,
              status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
            },
          }),
          this.invoiceRepository
            .createQueryBuilder('inv')
            .innerJoin('inv.appointment', 'appt')
            .where('appt.customerUserId = :userId', {
              userId: currentUser.userId,
            })
            .andWhere('inv.paymentStatus IN (:...statuses)', {
              statuses: [PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID],
            })
            .getCount(),
          this.reminderRepository
            .createQueryBuilder('rem')
            .innerJoin('rem.vehicle', 'veh')
            .where('veh.ownerUserId = :userId', {
              userId: currentUser.userId,
            })
            .andWhere('rem.status IN (:...statuses)', {
              statuses: [ReminderStatus.PENDING, ReminderStatus.SENT],
            })
            .getCount(),
        ]);

      return {
        role: currentUser.role,
        vehiclesCount,
        appointmentsCount,
        upcomingAppointmentsCount: pendingAppts,
        unpaidInvoicesCount: unpaidInvoices,
        activeRemindersCount: activeReminders,
      };
    }

    if (currentUser.role === UserRole.TECHNICIAN) {
      const techId = currentUser.technicianId ?? -1;
      const [assignedTotal, activeServices, completedServices] =
        await Promise.all([
          this.appointmentRepository.count({
            where: { technicianId: techId },
          }),
          this.appointmentRepository.count({
            where: {
              technicianId: techId,
              status: In([AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED]),
            },
          }),
          this.appointmentRepository.count({
            where: {
              technicianId: techId,
              status: AppointmentStatus.COMPLETED,
            },
          }),
        ]);

      return {
        role: currentUser.role,
        assignedTotal,
        activeServices,
        completedServices,
      };
    }

    const [
      customersCount,
      techniciansCount,
      vehiclesCount,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      lowStockItems,
      unpaidInvoices,
      revenueRow,
      activeReminders,
      userAccountsCount,
      productsCount,
      invoicesCount,
      reservations,
      pendingPayments,
      topProducts,
      topServices,
      salesRows,
    ] = await Promise.all([
      this.userRepository.count({ where: { role: UserRole.CUSTOMER } }),
      this.technicianRepository.count(),
      this.vehicleRepository.count(),
      this.appointmentRepository.count({
        where: { status: AppointmentStatus.PENDING },
      }),
      this.appointmentRepository.count({
        where: { status: AppointmentStatus.CONFIRMED },
      }),
      this.appointmentRepository.count({
        where: { status: AppointmentStatus.COMPLETED },
      }),
      this.inventoryRepository
        .createQueryBuilder('item')
        .where('item.isActive = 1')
        .andWhere('item.quantityInStock <= item.reorderLevel')
        .getCount(),
      this.invoiceRepository.count({
        where: {
          paymentStatus: In([PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID]),
        },
      }),
      this.paymentRepository
        .createQueryBuilder('payment')
        .select('COALESCE(SUM(payment.amount), 0)', 'totalCollected')
        .getRawOne<{ totalCollected: string }>(),
      this.reminderRepository.count({
        where: { status: In([ReminderStatus.PENDING, ReminderStatus.SENT]) },
      }),
      this.userRepository.count(),
      this.inventoryRepository.count({ where: { isActive: true } }),
      this.invoiceRepository.count(),
      this.appointmentRepository.createQueryBuilder('appt')
        .leftJoinAndSelect('appt.customer', 'customer')
        .leftJoinAndSelect('appt.vehicle', 'vehicle')
        .leftJoinAndSelect('appt.serviceType', 'serviceType')
        .where('appt.status IN (:...statuses)', { statuses: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED] })
        .andWhere('appt.scheduledStart >= :now', { now: new Date() })
        .orderBy('appt.scheduledStart', 'ASC').take(5).getMany(),
      this.invoiceRepository.find({
        where: { paymentStatus: In([PaymentStatus.UNPAID, PaymentStatus.PARTIALLY_PAID]) },
        relations: ['appointment', 'appointment.customer', 'payments'],
        order: { invoiceDate: 'DESC' },
        take: 5,
      }),
      this.appointmentItemRepository.createQueryBuilder('sold')
        .innerJoin('sold.inventoryItem', 'product')
        .select('product.itemId', 'id').addSelect('product.itemName', 'name')
        .addSelect('SUM(sold.quantityUsed)', 'quantity')
        .groupBy('product.itemId').addGroupBy('product.itemName')
        .orderBy('SUM(sold.quantityUsed)', 'DESC').limit(5).getRawMany(),
      this.appointmentRepository.createQueryBuilder('appt')
        .innerJoin('appt.serviceType', 'service')
        .where('appt.status IN (:...statuses)', { statuses: [AppointmentStatus.PENDING, AppointmentStatus.CONFIRMED, AppointmentStatus.COMPLETED] })
        .select('service.serviceTypeId', 'id').addSelect('service.serviceName', 'name')
        .addSelect('COUNT(appt.appointmentId)', 'bookings')
        .groupBy('service.serviceTypeId').addGroupBy('service.serviceName')
        .orderBy('COUNT(appt.appointmentId)', 'DESC').limit(5).getRawMany(),
      this.getSalesRows(salesPeriod),
    ]);

    return {
      role: currentUser.role,
      customersCount,
      techniciansCount,
      vehiclesCount,
      pendingAppointments,
      confirmedAppointments,
      completedAppointments,
      lowStockItems,
      unpaidInvoices,
      totalCollectedRevenue: Number(revenueRow?.totalCollected ?? 0),
      activeReminders,
      userAccountsCount,
      productsCount,
      invoicesCount,
      reservations: reservations.map((appointment) => ({
        appointmentId: appointment.appointmentId,
        scheduledStart: appointment.scheduledStart,
        status: appointment.status,
        serviceNameSnapshot: appointment.serviceNameSnapshot,
        customer: { fullName: appointment.customer?.fullName ?? 'Customer' },
        vehicle: { plateNumber: appointment.vehicle?.plateNumber ?? '' },
        serviceType: { serviceName: appointment.serviceType?.serviceName ?? 'Service' },
      })),
      pendingPayments: pendingPayments.map((invoice) => ({
        invoiceId: invoice.invoiceId,
        customerName: invoice.appointment?.customer?.fullName ?? 'Customer',
        amount: Math.max(0, Number(invoice.totalAmount) - (invoice.payments ?? []).reduce((sum, payment) => sum + Number(payment.amount), 0)),
        paymentStatus: invoice.paymentStatus,
      })),
      topProducts: topProducts.map((row) => ({ ...row, quantity: Number(row.quantity) })),
      topServices: topServices.map((row) => ({ ...row, bookings: Number(row.bookings) })),
      salesPeriod,
      sales: salesRows,
    };
  }

  private getSalesRows(period: string) {
    const safePeriod = ['year', 'month', 'week'].includes(period) ? period : 'year';
    const now = new Date();
    let start: Date;
    let end: Date;
    let bucket: string;
    if (safePeriod === 'year') {
      start = new Date(now.getFullYear(), 0, 1);
      end = new Date(now.getFullYear() + 1, 0, 1);
      bucket = "DATE_FORMAT(invoice.invoiceDate, '%b')";
    } else if (safePeriod === 'month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      bucket = "DATE_FORMAT(invoice.invoiceDate, '%d')";
    } else {
      const day = (now.getDay() + 6) % 7;
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
      bucket = "DATE_FORMAT(invoice.invoiceDate, '%a')";
    }
    return this.invoiceRepository.createQueryBuilder('invoice')
      .select(bucket, 'label')
      .addSelect('SUM(invoice.laborCost)', 'serviceSales')
      .addSelect('SUM(invoice.itemsCost)', 'productSales')
      .where('invoice.paymentStatus != :voided', { voided: PaymentStatus.VOIDED })
      .andWhere('invoice.invoiceDate >= :start AND invoice.invoiceDate < :end', { start, end })
      .groupBy(bucket).orderBy('MIN(invoice.invoiceDate)', 'ASC').getRawMany()
      .then((rows) => rows.map((row) => ({
        label: row.label,
        serviceSales: Number(row.serviceSales ?? 0),
        productSales: Number(row.productSales ?? 0),
      })));
  }
}
