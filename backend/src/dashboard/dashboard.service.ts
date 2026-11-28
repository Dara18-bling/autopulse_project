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
  ) {}

  async getSummary(currentUser: AuthenticatedUser) {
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
    };
  }
}
