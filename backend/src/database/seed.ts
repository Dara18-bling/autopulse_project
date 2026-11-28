import 'reflect-metadata';
import * as bcrypt from 'bcrypt';
import { Invoice } from '../billing/entities/invoice.entity';
import { Payment } from '../billing/entities/payment.entity';
import {
  AccountStatus,
  AppointmentStatus,
  InventoryTransactionType,
  PaymentMethod,
  PaymentStatus,
  ReminderStatus,
  ReminderType,
  ServiceProgress,
  TechnicianAvailability,
  UserRole,
} from '../common/enums/autopulse.enums';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { MaintenanceReminder } from '../vehicle-maintenance/entities/maintenance-reminder.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { AppDataSource } from './data-source';

async function seed() {
  await AppDataSource.initialize();
  console.log('Connected to MySQL. Seeding AutoPulse demonstration data...');

  const userRepo = AppDataSource.getRepository(UserAccount);
  const existingManager = await userRepo.findOne({
    where: { email: 'manager@autopulse.local' },
  });

  if (existingManager) {
    console.log('Seed data already present (manager@autopulse.local found). Skipping.');
    await AppDataSource.destroy();
    return;
  }

  await AppDataSource.transaction(async (manager) => {
    const managerHash = await bcrypt.hash('Manager123!', 10);
    const techHash = await bcrypt.hash('Tech123!', 10);
    const customerHash = await bcrypt.hash('Customer123!', 10);

    const workshopManager = await manager.save(
      UserAccount,
      manager.create(UserAccount, {
        fullName: 'Sandara Torres',
        email: 'manager@autopulse.local',
        passwordHash: managerHash,
        phoneNumber: '09170001001',
        role: UserRole.WORKSHOP_MANAGER,
        accountStatus: AccountStatus.ACTIVE,
      }),
    );

    const techUser1 = await manager.save(
      UserAccount,
      manager.create(UserAccount, {
        fullName: 'Marco Villanueva',
        email: 'tech1@autopulse.local',
        passwordHash: techHash,
        phoneNumber: '09170002001',
        role: UserRole.TECHNICIAN,
        accountStatus: AccountStatus.ACTIVE,
      }),
    );

    const techUser2 = await manager.save(
      UserAccount,
      manager.create(UserAccount, {
        fullName: 'Elena Reyes',
        email: 'tech2@autopulse.local',
        passwordHash: techHash,
        phoneNumber: '09170002002',
        role: UserRole.TECHNICIAN,
        accountStatus: AccountStatus.ACTIVE,
      }),
    );

    const customer1 = await manager.save(
      UserAccount,
      manager.create(UserAccount, {
        fullName: 'Mia Santos',
        email: 'mia@autopulse.local',
        passwordHash: customerHash,
        phoneNumber: '09171234567',
        role: UserRole.CUSTOMER,
        accountStatus: AccountStatus.ACTIVE,
      }),
    );

    const customer2 = await manager.save(
      UserAccount,
      manager.create(UserAccount, {
        fullName: 'Carlos Mendoza',
        email: 'carlos@autopulse.local',
        passwordHash: customerHash,
        phoneNumber: '09179876543',
        role: UserRole.CUSTOMER,
        accountStatus: AccountStatus.ACTIVE,
      }),
    );

    const tech1 = await manager.save(
      Technician,
      manager.create(Technician, {
        userId: techUser1.userId,
        specialization: 'Engine & Preventive Maintenance',
        availabilityStatus: TechnicianAvailability.AVAILABLE,
        hireDate: '2024-03-15',
        shiftStart: '08:00:00',
        shiftEnd: '17:00:00',
      }),
    );

    const tech2 = await manager.save(
      Technician,
      manager.create(Technician, {
        userId: techUser2.userId,
        specialization: 'Brakes, Suspension & Diagnostics',
        availabilityStatus: TechnicianAvailability.AVAILABLE,
        hireDate: '2024-07-01',
        shiftStart: '09:00:00',
        shiftEnd: '18:00:00',
      }),
    );

    const vios = await manager.save(
      Vehicle,
      manager.create(Vehicle, {
        ownerUserId: customer1.userId,
        plateNumber: 'ABC1234',
        make: 'Toyota',
        model: 'Vios',
        year: 2022,
        chassisNumber: 'CHS1234567890',
        currentMileage: 35000,
      }),
    );

    const civic = await manager.save(
      Vehicle,
      manager.create(Vehicle, {
        ownerUserId: customer1.userId,
        plateNumber: 'XYZ5678',
        make: 'Honda',
        model: 'Civic',
        year: 2021,
        chassisNumber: 'CHS9876543210',
        currentMileage: 42000,
      }),
    );

    const ranger = await manager.save(
      Vehicle,
      manager.create(Vehicle, {
        ownerUserId: customer2.userId,
        plateNumber: 'DEF9012',
        make: 'Ford',
        model: 'Ranger',
        year: 2023,
        chassisNumber: 'CHS5554443332',
        currentMileage: 21500,
      }),
    );

    const oilChange = await manager.save(
      ServiceType,
      manager.create(ServiceType, {
        serviceName: 'Oil Change & Filter Replacement',
        description: 'Full synthetic engine oil replacement and oil filter check.',
        estimatedDuration: 60,
        basePrice: 850.0,
        recommendedIntervalKm: 5000,
        recommendedIntervalMonths: 6,
        isActive: true,
      }),
    );

    const brakeService = await manager.save(
      ServiceType,
      manager.create(ServiceType, {
        serviceName: 'Brake Inspection & Pad Service',
        description: 'Inspect rotors, calipers, brake fluid, and replace pads if worn.',
        estimatedDuration: 90,
        basePrice: 1200.0,
        recommendedIntervalKm: 20000,
        recommendedIntervalMonths: 12,
        isActive: true,
      }),
    );

    const pms = await manager.save(
      ServiceType,
      manager.create(ServiceType, {
        serviceName: 'Comprehensive Periodic Maintenance (PMS)',
        description: 'Multi-point inspection, fluids top-up, air & cabin filter check.',
        estimatedDuration: 120,
        basePrice: 2200.0,
        recommendedIntervalKm: 10000,
        recommendedIntervalMonths: 12,
        isActive: true,
      }),
    );

    const wheelAlignment = await manager.save(
      ServiceType,
      manager.create(ServiceType, {
        serviceName: 'Wheel Alignment & Tire Rotation',
        description: 'Four-wheel computerized alignment and tire balancing.',
        estimatedDuration: 75,
        basePrice: 1500.0,
        recommendedIntervalKm: 10000,
        recommendedIntervalMonths: 6,
        isActive: true,
      }),
    );

    const oilItem = await manager.save(
      InventoryItem,
      manager.create(InventoryItem, {
        sku: 'OIL-5W30',
        itemName: '5W-30 Full Synthetic Engine Oil (1L)',
        category: 'Automotive Fluid',
        description: 'API SP synthetic motor oil for gasoline engines.',
        quantityInStock: 26,
        unitOfMeasure: 'bottle',
        reorderLevel: 8,
        unitCost: 420.0,
        supplierName: 'AutoLube Distributors Inc.',
        isActive: true,
      }),
    );

    const filterItem = await manager.save(
      InventoryItem,
      manager.create(InventoryItem, {
        sku: 'FLT-OIL-01',
        itemName: 'Spin-On Oil Filter Standard',
        category: 'Spare Part',
        description: 'OEM-grade replacement oil filter.',
        quantityInStock: 18,
        unitOfMeasure: 'piece',
        reorderLevel: 6,
        unitCost: 240.0,
        supplierName: 'Metro Parts Supply',
        isActive: true,
      }),
    );

    const brakePadItem = await manager.save(
      InventoryItem,
      manager.create(InventoryItem, {
        sku: 'BRK-PAD-FR',
        itemName: 'Ceramic Front Brake Pad Set',
        category: 'Spare Part',
        description: 'Low-dust ceramic front brake pad kit.',
        quantityInStock: 3,
        unitOfMeasure: 'set',
        reorderLevel: 5,
        unitCost: 1450.0,
        supplierName: 'StopRight Components',
        isActive: true,
      }),
    );

    const coolantItem = await manager.save(
      InventoryItem,
      manager.create(InventoryItem, {
        sku: 'CLN-PREMIX',
        itemName: 'Long-Life Radiator Coolant (1L)',
        category: 'Automotive Fluid',
        description: 'Pre-mixed ethylene glycol engine coolant.',
        quantityInStock: 15,
        unitOfMeasure: 'bottle',
        reorderLevel: 5,
        unitCost: 260.0,
        supplierName: 'AutoLube Distributors Inc.',
        isActive: true,
      }),
    );

    for (const inv of [oilItem, filterItem, brakePadItem, coolantItem]) {
      await manager.save(
        InventoryTransaction,
        manager.create(InventoryTransaction, {
          itemId: inv.itemId,
          transactionType: InventoryTransactionType.INCOMING,
          quantity: inv.quantityInStock,
          transactionDate: new Date('2026-11-01T08:00:00Z'),
          responsibleUserId: workshopManager.userId,
          appointmentId: null,
          notes: 'Initial seeded workshop stock.',
        }),
      );
    }

    const completedStart = new Date('2026-11-10T09:00:00Z');
    const completedEnd = new Date('2026-11-10T10:00:00Z');
    const completedAppt = await manager.save(
      Appointment,
      manager.create(Appointment, {
        customerUserId: customer1.userId,
        vehicleId: vios.vehicleId,
        serviceTypeId: oilChange.serviceTypeId,
        technicianId: tech1.technicianId,
        scheduledStart: completedStart,
        scheduledEnd: completedEnd,
        status: AppointmentStatus.COMPLETED,
        serviceProgress: ServiceProgress.COMPLETED,
        customerNotes: 'Routine 35,000 km oil change.',
        inspectionNotes: 'No oil leaks detected. Belts in good condition.',
        dateStarted: new Date('2026-11-10T09:05:00Z'),
        dateCompleted: new Date('2026-11-10T09:55:00Z'),
        odometerReading: 35000,
        diagnosis: 'Routine oil degradation; normal wear.',
        repairNotes: 'Drained old oil, replaced filter, refilled 4L 5W-30 oil.',
        laborHours: 1.0,
      }),
    );

    await manager.save(
      AppointmentItem,
      manager.create(AppointmentItem, {
        appointmentId: completedAppt.appointmentId,
        itemId: oilItem.itemId,
        quantityUsed: 4,
        unitCostAtUse: 420.0,
      }),
    );
    await manager.save(
      AppointmentItem,
      manager.create(AppointmentItem, {
        appointmentId: completedAppt.appointmentId,
        itemId: filterItem.itemId,
        quantityUsed: 1,
        unitCostAtUse: 240.0,
      }),
    );

    await manager.save(
      InventoryTransaction,
      manager.create(InventoryTransaction, {
        itemId: oilItem.itemId,
        transactionType: InventoryTransactionType.USAGE,
        quantity: 4,
        transactionDate: new Date('2026-11-10T09:30:00Z'),
        responsibleUserId: techUser1.userId,
        appointmentId: completedAppt.appointmentId,
        notes: 'Used 4 bottles for Toyota Vios oil change.',
      }),
    );
    await manager.save(
      InventoryTransaction,
      manager.create(InventoryTransaction, {
        itemId: filterItem.itemId,
        transactionType: InventoryTransactionType.USAGE,
        quantity: 1,
        transactionDate: new Date('2026-11-10T09:30:00Z'),
        responsibleUserId: techUser1.userId,
        appointmentId: completedAppt.appointmentId,
        notes: 'Used 1 oil filter for Toyota Vios oil change.',
      }),
    );

    const invoice1 = await manager.save(
      Invoice,
      manager.create(Invoice, {
        appointmentId: completedAppt.appointmentId,
        invoiceDate: new Date('2026-11-10T10:05:00Z'),
        laborCost: 850.0,
        itemsCost: 1920.0,
        totalAmount: 2770.0,
        paymentStatus: PaymentStatus.PAID,
        paymentMethod: PaymentMethod.CASH,
        paidAt: new Date('2026-11-10T10:15:00Z'),
      }),
    );

    await manager.save(
      Payment,
      manager.create(Payment, {
        invoiceId: invoice1.invoiceId,
        amount: 2770.0,
        paymentMethod: PaymentMethod.CASH,
        paymentDate: new Date('2026-11-10T10:15:00Z'),
        referenceNumber: 'OR-2026-0001',
        recordedByUserId: workshopManager.userId,
        notes: 'Full cash payment settled at counter.',
      }),
    );

    const futureDate1 = new Date(Date.now() + 2 * 86_400_000);
    futureDate1.setUTCHours(9, 0, 0, 0);
    const futureEnd1 = new Date(futureDate1.getTime() + 90 * 60_000);

    await manager.save(
      Appointment,
      manager.create(Appointment, {
        customerUserId: customer1.userId,
        vehicleId: civic.vehicleId,
        serviceTypeId: brakeService.serviceTypeId,
        technicianId: tech2.technicianId,
        scheduledStart: futureDate1,
        scheduledEnd: futureEnd1,
        status: AppointmentStatus.CONFIRMED,
        serviceProgress: ServiceProgress.UNDER_INSPECTION,
        customerNotes: 'Slight squeaking noise on front left brake.',
        inspectionNotes: 'Vehicle received and queued for pad measurement.',
        odometerReading: 42000,
        dateStarted: new Date(),
      }),
    );

    const futureDate2 = new Date(Date.now() + 4 * 86_400_000);
    futureDate2.setUTCHours(13, 0, 0, 0);
    const futureEnd2 = new Date(futureDate2.getTime() + 120 * 60_000);

    await manager.save(
      Appointment,
      manager.create(Appointment, {
        customerUserId: customer2.userId,
        vehicleId: ranger.vehicleId,
        serviceTypeId: pms.serviceTypeId,
        technicianId: null,
        scheduledStart: futureDate2,
        scheduledEnd: futureEnd2,
        status: AppointmentStatus.PENDING,
        serviceProgress: null,
        customerNotes: '20k-ish PMS check before long trip.',
      }),
    );

    await manager.save(
      MaintenanceReminder,
      manager.create(MaintenanceReminder, {
        vehicleId: vios.vehicleId,
        serviceTypeId: oilChange.serviceTypeId,
        reminderType: ReminderType.DATE_AND_MILEAGE,
        dueDate: '2027-05-10',
        dueMileage: 40000,
        status: ReminderStatus.PENDING,
        notes: 'Next oil change due at 40,000 km or 6 months after last service.',
      }),
    );

    await manager.save(
      MaintenanceReminder,
      manager.create(MaintenanceReminder, {
        vehicleId: civic.vehicleId,
        serviceTypeId: wheelAlignment.serviceTypeId,
        reminderType: ReminderType.MILEAGE,
        dueDate: null,
        dueMileage: 45000,
        status: ReminderStatus.PENDING,
        notes: 'Recommended wheel alignment check at 45,000 km.',
      }),
    );
  });

  console.log('Seed completed successfully!');
  await AppDataSource.destroy();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
