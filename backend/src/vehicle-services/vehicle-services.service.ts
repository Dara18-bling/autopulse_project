import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  AppointmentStatus,
  InventoryTransactionType,
  PaymentStatus,
  ServiceProgress,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { VehicleMaintenanceService } from '../vehicle-maintenance/vehicle-maintenance.service';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import {
  AddAppointmentItemDto,
  QueryVehicleServicesDto,
  UpdateAppointmentItemDto,
} from './dto/appointment-item.dto';
import {
  StartVehicleServiceDto,
  UpdateVehicleServiceDto,
} from './dto/vehicle-service.dto';
import { AppointmentItem } from './entities/appointment-item.entity';

const ALLOWED_TRANSITIONS: Record<string, ServiceProgress[]> = {
  NONE: [ServiceProgress.VEHICLE_RECEIVED, ServiceProgress.UNDER_INSPECTION],
  [ServiceProgress.VEHICLE_RECEIVED]: [
    ServiceProgress.UNDER_INSPECTION,
    ServiceProgress.IN_PROGRESS,
  ],
  [ServiceProgress.UNDER_INSPECTION]: [
    ServiceProgress.IN_PROGRESS,
    ServiceProgress.COMPLETED,
  ],
  [ServiceProgress.IN_PROGRESS]: [
    ServiceProgress.UNDER_INSPECTION,
    ServiceProgress.COMPLETED,
  ],
  [ServiceProgress.COMPLETED]: [ServiceProgress.UNDER_INSPECTION],
  [ServiceProgress.RELEASED]: [],
};

@Injectable()
export class VehicleServicesService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    @InjectRepository(AppointmentItem)
    private readonly appointmentItemRepository: Repository<AppointmentItem>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    private readonly maintenanceService: VehicleMaintenanceService,
    private readonly dataSource: DataSource,
  ) {}

  private assertOdometerReading(
    appt: Appointment,
    reading: number,
    currentUser: AuthenticatedUser,
  ) {
    if (currentUser.role === UserRole.WORKSHOP_MANAGER) {
      return;
    }
    const minimum = Math.max(
      appt.vehicle.currentMileage,
      appt.odometerReading ?? 0,
    );
    if (reading < minimum) {
      throw new BadRequestException(
        `Odometer reading (${reading} km) cannot be less than the recorded mileage (${minimum} km).`,
      );
    }
  }

  private assertWriteAccess(
    appt: Appointment,
    currentUser: AuthenticatedUser,
  ) {
    if (currentUser.role === UserRole.WORKSHOP_MANAGER) return;
    if (
      currentUser.role === UserRole.TECHNICIAN &&
      currentUser.technicianId &&
      appt.technicianId === currentUser.technicianId
    ) {
      return;
    }
    throw new ForbiddenException(
      'Only the assigned technician or a workshop manager may update this service record.',
    );
  }

  private assertCostOverrideAllowed(
    dto: { unitCostAtUse?: number },
    currentUser: AuthenticatedUser,
  ) {
    if (
      dto.unitCostAtUse !== undefined &&
      currentUser.role !== UserRole.WORKSHOP_MANAGER
    ) {
      throw new ForbiddenException(
        'Only a workshop manager may override part costs.',
      );
    }
  }

  private assertReadAccess(appt: Appointment, currentUser: AuthenticatedUser) {
    if (currentUser.role === UserRole.WORKSHOP_MANAGER) return;
    if (
      currentUser.role === UserRole.CUSTOMER &&
      appt.customerUserId === currentUser.userId
    ) {
      return;
    }
    if (
      currentUser.role === UserRole.TECHNICIAN &&
      currentUser.technicianId &&
      appt.technicianId === currentUser.technicianId
    ) {
      return;
    }
    throw new ForbiddenException(
      'You do not have permission to access this vehicle service record.',
    );
  }

  async findAll(
    query: QueryVehicleServicesDto,
    currentUser: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.appointmentRepository
      .createQueryBuilder('appt')
      .leftJoinAndSelect('appt.customer', 'customer')
      .leftJoinAndSelect('appt.vehicle', 'vehicle')
      .leftJoinAndSelect('appt.serviceType', 'serviceType')
      .leftJoinAndSelect('appt.technician', 'technician')
      .leftJoinAndSelect('technician.user', 'technicianUser')
      .leftJoinAndSelect('appt.appointmentItems', 'appointmentItems')
      .leftJoinAndSelect('appointmentItems.inventoryItem', 'inventoryItem')
      .leftJoinAndSelect('appt.invoice', 'invoice')
      .where('appt.status != :cancelled', {
        cancelled: AppointmentStatus.CANCELLED,
      });

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('appt.customerUserId = :customerUserId', {
        customerUserId: currentUser.userId,
      });
    } else if (currentUser.role === UserRole.TECHNICIAN) {
      if (!currentUser.technicianId) {
        return { data: [], meta: { total: 0, page, limit, totalPages: 1 } };
      }
      qb.andWhere('appt.technicianId = :techId', {
        techId: currentUser.technicianId,
      });
    }

    if (query.serviceProgress) {
      qb.andWhere('appt.serviceProgress = :progress', {
        progress: query.serviceProgress,
      });
    }
    if (query.vehicleId) {
      qb.andWhere('appt.vehicleId = :vehicleId', {
        vehicleId: query.vehicleId,
      });
    }

    if (currentUser.role === UserRole.WORKSHOP_MANAGER) {
      qb.orderBy('appt.appointmentId', 'ASC');
    } else {
      qb.orderBy('appt.scheduledStart', 'DESC');
    }
    qb
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data: protectUserContacts(data, currentUser),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(appointmentId: number, currentUser: AuthenticatedUser) {
    const appt = await this.appointmentRepository.findOne({
      where: { appointmentId },
      relations: [
        'customer',
        'vehicle',
        'serviceType',
        'technician',
        'technician.user',
        'appointmentItems',
        'appointmentItems.inventoryItem',
        'invoice',
      ],
    });
    if (!appt) {
      throw new NotFoundException(
        `Vehicle service appointment #${appointmentId} not found.`,
      );
    }

    this.assertReadAccess(appt, currentUser);
    return protectUserContacts(appt, currentUser);
  }

  async startService(
    dto: StartVehicleServiceDto,
    currentUser: AuthenticatedUser,
  ) {
    const appt = await this.appointmentRepository.findOne({
      where: { appointmentId: dto.appointmentId },
      relations: ['vehicle', 'serviceType'],
    });
    if (!appt) {
      throw new NotFoundException(
        `Appointment #${dto.appointmentId} not found.`,
      );
    }
    this.assertWriteAccess(appt, currentUser);

    if (appt.status === AppointmentStatus.CANCELLED) {
      throw new ConflictException(
        'Cannot start vehicle service on a cancelled appointment.',
      );
    }
    if (appt.serviceProgress !== null) {
      throw new ConflictException(
        `Service workflow already started (current stage: ${appt.serviceProgress}). Use PATCH instead.`,
      );
    }

    const initialStage =
      dto.serviceProgress ?? ServiceProgress.VEHICLE_RECEIVED;
    if (!ALLOWED_TRANSITIONS.NONE.includes(initialStage)) {
      throw new BadRequestException(
        'Initial serviceProgress must be VEHICLE_RECEIVED or UNDER_INSPECTION.',
      );
    }

    if (dto.odometerReading !== undefined) {
      this.assertOdometerReading(appt, dto.odometerReading, currentUser);
      appt.odometerReading = dto.odometerReading;
      if (dto.odometerReading > appt.vehicle.currentMileage) {
        appt.vehicle.currentMileage = dto.odometerReading;
        await this.vehicleRepository.save(appt.vehicle);
      }
    }

    appt.serviceProgress = initialStage;
    if (appt.status === AppointmentStatus.PENDING) {
      appt.status = AppointmentStatus.CONFIRMED;
    }
    if (dto.inspectionNotes !== undefined) {
      appt.inspectionNotes = dto.inspectionNotes.trim() || null;
    }
    appt.dateStarted = appt.dateStarted ?? new Date();

    await this.appointmentRepository.save(appt);
    return this.findOne(appt.appointmentId, currentUser);
  }

  async updateService(
    appointmentId: number,
    dto: UpdateVehicleServiceDto,
    currentUser: AuthenticatedUser,
  ) {
    const appt = await this.appointmentRepository.findOne({
      where: { appointmentId },
      relations: ['vehicle', 'serviceType', 'invoice'],
    });
    if (!appt) {
      throw new NotFoundException(
        `Vehicle service appointment #${appointmentId} not found.`,
      );
    }

    this.assertWriteAccess(appt, currentUser);

    if (appt.status === AppointmentStatus.CANCELLED) {
      throw new ConflictException(
        'Cannot update service details on a cancelled appointment.',
      );
    }

    if (appt.serviceProgress === ServiceProgress.RELEASED) {
      throw new ConflictException(
        'Service record is already RELEASED and preserved as historical data.',
      );
    }

    if (dto.serviceProgress !== undefined) {
      const currentKey = appt.serviceProgress ?? 'NONE';
      if (dto.serviceProgress !== appt.serviceProgress) {
        const allowed = ALLOWED_TRANSITIONS[currentKey] ?? [];
        if (!allowed.includes(dto.serviceProgress)) {
          throw new BadRequestException(
            `Invalid service progress transition from ${currentKey} to ${dto.serviceProgress}. Allowed next stages: ${allowed.join(', ') || 'none'}.`,
          );
        }
        appt.serviceProgress = dto.serviceProgress;
      }

      if (
        dto.serviceProgress === ServiceProgress.IN_PROGRESS &&
        !appt.dateStarted
      ) {
        appt.dateStarted = new Date();
      }

      if (dto.serviceProgress === ServiceProgress.COMPLETED) {
        appt.dateStarted = appt.dateStarted ?? new Date();
        appt.dateCompleted = appt.dateCompleted ?? new Date();
        appt.status = AppointmentStatus.COMPLETED;
      }
    }

    if (dto.inspectionNotes !== undefined) {
      appt.inspectionNotes = dto.inspectionNotes.trim() || null;
    }
    if (dto.diagnosis !== undefined) {
      appt.diagnosis = dto.diagnosis.trim() || null;
    }
    if (dto.repairNotes !== undefined) {
      appt.repairNotes = dto.repairNotes.trim() || null;
    }
    if (dto.laborHours !== undefined) {
      if (appt.serviceProgress === null) {
        throw new ConflictException(
          'Start service before recording labor hours.',
        );
      }
      if (appt.invoice) {
        throw new ConflictException(
          'Labor hours cannot be changed after invoicing.',
        );
      }
      appt.laborHours = Number(dto.laborHours);
    }

    if (dto.odometerReading !== undefined) {
      this.assertOdometerReading(appt, dto.odometerReading, currentUser);
      appt.odometerReading = dto.odometerReading;
      if (dto.odometerReading > appt.vehicle.currentMileage) {
        appt.vehicle.currentMileage = dto.odometerReading;
        await this.vehicleRepository.save(appt.vehicle);
      }
    }

    await this.appointmentRepository.save(appt);

    if (appt.serviceProgress === ServiceProgress.COMPLETED) {
      await this.maintenanceService.markMatchingRemindersCompleted(
        appt.vehicleId,
        appt.serviceTypeId,
      );
      await this.maintenanceService.generateForVehicle(appt.vehicleId, {
        onlyServiceTypeId: appt.serviceTypeId,
        referenceMileage: appt.odometerReading ?? appt.vehicle.currentMileage,
        referenceDate: appt.dateCompleted ?? new Date(),
      });
    }

    return this.findOne(appointmentId, currentUser);
  }

  async getAppointmentItems(
    appointmentId: number,
    currentUser: AuthenticatedUser,
  ) {
    await this.findOne(appointmentId, currentUser);
    return this.appointmentItemRepository.find({
      where: { appointmentId },
      relations: ['inventoryItem'],
    });
  }

  async addAppointmentItem(
    appointmentId: number,
    dto: AddAppointmentItemDto,
    currentUser: AuthenticatedUser,
  ) {
    this.assertCostOverrideAllowed(dto, currentUser);
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: ['invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(`Appointment #${appointmentId} not found.`);
      }
      this.assertWriteAccess(appt, currentUser);

      if (
        appt.status === AppointmentStatus.CANCELLED ||
        appt.serviceProgress === ServiceProgress.RELEASED ||
        (appt.invoice && appt.invoice.paymentStatus !== PaymentStatus.VOIDED)
      ) {
        throw new ConflictException(
          'Inventory usage conflicts with current records. The appointment may be finalized, released, or already invoiced.',
        );
      }

      const existingUsage = await manager.findOne(AppointmentItem, {
        where: { appointmentId, itemId: dto.itemId },
      });
      if (existingUsage) {
        throw new ConflictException(
          'This inventory item is already recorded on the appointment. Update its quantity with PATCH to avoid duplicate stock deductions.',
        );
      }

      const item = await manager.findOne(InventoryItem, {
        where: { itemId: dto.itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item || !item.isActive) {
        throw new NotFoundException(
          `Active inventory item #${dto.itemId} not found.`,
        );
      }

      const qty = Number(dto.quantityUsed);
      const currentStock = Number(item.quantityInStock);
      if (currentStock < qty) {
        throw new ConflictException(
          `Inventory usage conflicts with current records. Insufficient stock for "${item.itemName}" (available: ${currentStock}, requested: ${qty}).`,
        );
      }

      item.quantityInStock = Number((currentStock - qty).toFixed(2));
      await manager.save(InventoryItem, item);

      const appItem = manager.create(AppointmentItem, {
        appointmentId,
        itemId: item.itemId,
        quantityUsed: qty,
        unitCostAtUse:
          dto.unitCostAtUse !== undefined
            ? Number(dto.unitCostAtUse)
            : Number(item.unitCost),
      });
      const saved = await manager.save(AppointmentItem, appItem);

      const tx = manager.create(InventoryTransaction, {
        itemId: item.itemId,
        transactionType: InventoryTransactionType.USAGE,
        quantity: qty,
        transactionDate: new Date(),
        responsibleUserId: currentUser.userId,
        appointmentId,
        notes: `Used ${qty} ${item.unitOfMeasure} for appointment #${appointmentId}.`,
      });
      await manager.save(InventoryTransaction, tx);

      return manager.findOne(AppointmentItem, {
        where: { appointmentId: saved.appointmentId, itemId: saved.itemId },
        relations: ['inventoryItem'],
      });
    });
  }

  async updateAppointmentItem(
    appointmentId: number,
    itemId: number,
    dto: UpdateAppointmentItemDto,
    currentUser: AuthenticatedUser,
  ) {
    this.assertCostOverrideAllowed(dto, currentUser);
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: ['invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(`Appointment #${appointmentId} not found.`);
      }
      this.assertWriteAccess(appt, currentUser);

      if (
        appt.status === AppointmentStatus.CANCELLED ||
        appt.serviceProgress === ServiceProgress.RELEASED ||
        (appt.invoice && appt.invoice.paymentStatus !== PaymentStatus.VOIDED)
      ) {
        throw new ConflictException(
          'Cannot modify parts on a finalized, released, or invoiced appointment.',
        );
      }

      const existing = await manager.findOne(AppointmentItem, {
        where: { appointmentId, itemId },
      });
      if (!existing) {
        throw new NotFoundException(
          `Appointment item (${appointmentId}, ${itemId}) not found.`,
        );
      }

      if (dto.quantityUsed !== undefined) {
        const nextQty = Number(dto.quantityUsed);
        const delta = Number((nextQty - Number(existing.quantityUsed)).toFixed(2));

        if (delta !== 0) {
          const item = await manager.findOne(InventoryItem, {
            where: { itemId },
            lock: { mode: 'pessimistic_write' },
          });
          if (!item) {
            throw new NotFoundException(`Inventory item #${itemId} not found.`);
          }

          const currentStock = Number(item.quantityInStock);
          if (delta > 0) {
            if (currentStock < delta) {
              throw new ConflictException(
                `Insufficient stock for additional ${delta} ${item.unitOfMeasure} (available: ${currentStock}).`,
              );
            }
            item.quantityInStock = Number((currentStock - delta).toFixed(2));
            await manager.save(InventoryItem, item);

            await manager.save(
              InventoryTransaction,
              manager.create(InventoryTransaction, {
                itemId,
                transactionType: InventoryTransactionType.USAGE,
                quantity: delta,
                transactionDate: new Date(),
                responsibleUserId: currentUser.userId,
                appointmentId,
                notes: `Additional usage (+${delta}) for appointment #${appointmentId}.`,
              }),
            );
          } else {
            const returnedQty = Math.abs(delta);
            item.quantityInStock = Number((currentStock + returnedQty).toFixed(2));
            await manager.save(InventoryItem, item);

            await manager.save(
              InventoryTransaction,
              manager.create(InventoryTransaction, {
                itemId,
                transactionType: InventoryTransactionType.RETURN,
                quantity: returnedQty,
                transactionDate: new Date(),
                responsibleUserId: currentUser.userId,
                appointmentId,
                notes: `Returned ${returnedQty} due to quantity edit on appointment #${appointmentId}.`,
              }),
            );
          }
          existing.quantityUsed = nextQty;
        }
      }

      if (dto.unitCostAtUse !== undefined) {
        existing.unitCostAtUse = Number(dto.unitCostAtUse);
      }

      await manager.save(AppointmentItem, existing);
      return manager.findOne(AppointmentItem, {
        where: { appointmentId, itemId },
        relations: ['inventoryItem'],
      });
    });
  }

  async removeAppointmentItem(
    appointmentId: number,
    itemId: number,
    currentUser: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: ['invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(`Appointment #${appointmentId} not found.`);
      }
      this.assertWriteAccess(appt, currentUser);

      if (
        appt.status === AppointmentStatus.CANCELLED ||
        appt.serviceProgress === ServiceProgress.RELEASED ||
        (appt.invoice && appt.invoice.paymentStatus !== PaymentStatus.VOIDED)
      ) {
        throw new ConflictException(
          'Cannot remove parts from a finalized, released, or invoiced appointment.',
        );
      }

      const existing = await manager.findOne(AppointmentItem, {
        where: { appointmentId, itemId },
      });
      if (!existing) {
        throw new NotFoundException(
          `Appointment item (${appointmentId}, ${itemId}) not found.`,
        );
      }

      const item = await manager.findOne(InventoryItem, {
        where: { itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (item) {
        const returnedQty = Number(existing.quantityUsed);
        item.quantityInStock = Number(
          (Number(item.quantityInStock) + returnedQty).toFixed(2),
        );
        await manager.save(InventoryItem, item);

        await manager.save(
          InventoryTransaction,
          manager.create(InventoryTransaction, {
            itemId,
            transactionType: InventoryTransactionType.RETURN,
            quantity: returnedQty,
            transactionDate: new Date(),
            responsibleUserId: currentUser.userId,
            appointmentId,
            notes: `Returned ${returnedQty} after removing part from appointment #${appointmentId}.`,
          }),
        );
      }

      await manager.remove(AppointmentItem, existing);
    });
  }
}
