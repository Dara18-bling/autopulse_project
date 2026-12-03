import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  AppointmentStatus,
  ReminderStatus,
  ReminderType,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { Appointment } from '../reservations/entities/appointment.entity';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { CreateMaintenanceReminderDto } from './dto/create-maintenance-reminder.dto';
import {
  QueryMaintenanceRemindersDto,
  UpdateMaintenanceReminderDto,
} from './dto/update-maintenance-reminder.dto';
import { MaintenanceReminder } from './entities/maintenance-reminder.entity';

@Injectable()
export class VehicleMaintenanceService {
  constructor(
    @InjectRepository(MaintenanceReminder)
    private readonly reminderRepository: Repository<MaintenanceReminder>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(ServiceType)
    private readonly serviceTypeRepository: Repository<ServiceType>,
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    private readonly dataSource: DataSource,
  ) {}

  private async getAssignedVehicleIds(technicianId?: number | null) {
    if (!technicianId) {
      return [];
    }
    const appointments = await this.appointmentRepository.find({
      where: { technicianId },
      select: { vehicleId: true },
    });
    return [...new Set(appointments.map((appointment) => appointment.vehicleId))];
  }

  private async assertVehicleAccessFor(
    vehicle: Vehicle,
    currentUser?: AuthenticatedUser,
    manager?: EntityManager,
  ) {
    if (!currentUser) {
      return;
    }
    if (
      currentUser.role === UserRole.CUSTOMER &&
      vehicle.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException(
        'You can only access reminders for your own vehicles.',
      );
    }
    if (currentUser.role === UserRole.TECHNICIAN) {
      const repository = manager
        ? manager.getRepository(Appointment)
        : this.appointmentRepository;
      const appointments = currentUser.technicianId
        ? await repository.find({
            where: { technicianId: currentUser.technicianId },
            select: { vehicleId: true },
          })
        : [];
      const assignedVehicleIds = [
        ...new Set(appointments.map((appointment) => appointment.vehicleId)),
      ];
      if (!assignedVehicleIds.includes(vehicle.vehicleId)) {
        throw new ForbiddenException(
          'You can only access reminders for vehicles assigned to you.',
        );
      }
    }
  }

  private async assertVehicleAccess(
    vehicleId: number,
    currentUser: AuthenticatedUser,
  ) {
    const vehicle = await this.vehicleRepository.findOne({
      where: { vehicleId },
    });
    if (!vehicle) {
      throw new NotFoundException(`Vehicle #${vehicleId} not found.`);
    }
    await this.assertVehicleAccessFor(vehicle, currentUser);
    return vehicle;
  }

  private addMonthsToIsoDate(baseDate: Date, months: number): string {
    const next = new Date(baseDate.getTime());
    next.setUTCMonth(next.getUTCMonth() + months);
    return next.toISOString().slice(0, 10);
  }

  private resolveRuleBasedTargets(
    reminderType: ReminderType,
    baseMileage: number,
    baseDate: Date,
    serviceType: ServiceType,
    explicitDueDate?: string,
    explicitDueMileage?: number,
  ) {
    let dueDate: string | null = explicitDueDate
      ? explicitDueDate.slice(0, 10)
      : null;
    let dueMileage: number | null =
      explicitDueMileage !== undefined ? explicitDueMileage : null;

    if (
      (reminderType === ReminderType.DATE ||
        reminderType === ReminderType.DATE_AND_MILEAGE) &&
      !dueDate &&
      serviceType.recommendedIntervalMonths
    ) {
      dueDate = this.addMonthsToIsoDate(
        baseDate,
        serviceType.recommendedIntervalMonths,
      );
    }

    if (
      (reminderType === ReminderType.MILEAGE ||
        reminderType === ReminderType.DATE_AND_MILEAGE) &&
      dueMileage === null &&
      serviceType.recommendedIntervalKm
    ) {
      dueMileage = baseMileage + serviceType.recommendedIntervalKm;
    }

    if (
      (reminderType === ReminderType.DATE ||
        reminderType === ReminderType.DATE_AND_MILEAGE) &&
      !dueDate
    ) {
      throw new BadRequestException(
        'dueDate is required when the service type has no recommendedIntervalMonths.',
      );
    }

    if (
      (reminderType === ReminderType.MILEAGE ||
        reminderType === ReminderType.DATE_AND_MILEAGE) &&
      dueMileage === null
    ) {
      throw new BadRequestException(
        'dueMileage is required when the service type has no recommendedIntervalKm.',
      );
    }

    return { dueDate, dueMileage };
  }

  async create(
    dto: CreateMaintenanceReminderDto,
    currentUser: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const vehicle = await manager.findOne(Vehicle, {
        where: { vehicleId: dto.vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) {
        throw new NotFoundException(`Vehicle #${dto.vehicleId} not found.`);
      }
      await this.assertVehicleAccessFor(vehicle, currentUser, manager);

      const serviceType = await manager.findOne(ServiceType, {
        where: { serviceTypeId: dto.serviceTypeId },
      });
      if (!serviceType) {
        throw new NotFoundException(
          `Service type #${dto.serviceTypeId} not found.`,
        );
      }

      const activeDuplicate = await manager.findOne(MaintenanceReminder, {
        where: {
          vehicleId: dto.vehicleId,
          serviceTypeId: dto.serviceTypeId,
          status: In([ReminderStatus.PENDING, ReminderStatus.SENT]),
        },
      });
      if (activeDuplicate) {
        throw new ConflictException(
          `An active maintenance reminder already exists for vehicle #${dto.vehicleId} and service "${serviceType.serviceName}".`,
        );
      }

      const { dueDate, dueMileage } = this.resolveRuleBasedTargets(
        dto.reminderType,
        vehicle.currentMileage,
        new Date(),
        serviceType,
        dto.dueDate,
        dto.dueMileage,
      );

      const status = dto.status ?? ReminderStatus.PENDING;
      const reminder = manager.create(MaintenanceReminder, {
        vehicleId: vehicle.vehicleId,
        serviceTypeId: serviceType.serviceTypeId,
        reminderType: dto.reminderType,
        dueDate,
        dueMileage,
        status,
        notificationSentAt: status === ReminderStatus.SENT ? new Date() : null,
        notes: dto.notes?.trim() || null,
      });

      const saved = await manager.save(MaintenanceReminder, reminder);
      return manager.findOne(MaintenanceReminder, {
        where: { reminderId: saved.reminderId },
        relations: ['vehicle', 'serviceType'],
      });
    });
  }

  /**
   * Rule-based calculation of upcoming maintenance from completed service
   * history (or current vehicle mileage/date) and ServiceType intervals.
   * Avoids duplicate PENDING/SENT reminders for the same vehicle + service type.
   */
  async generateForVehicle(
    vehicleId: number,
    options?: {
      onlyServiceTypeId?: number;
      referenceMileage?: number;
      referenceDate?: Date;
    },
    currentUser?: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const vehicle = await manager.findOne(Vehicle, {
        where: { vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) {
        throw new NotFoundException(`Vehicle #${vehicleId} not found.`);
      }
      await this.assertVehicleAccessFor(vehicle, currentUser, manager);

      const serviceTypeRepository = manager.getRepository(ServiceType);
      const reminderRepository = manager.getRepository(MaintenanceReminder);
      const appointmentRepository = manager.getRepository(Appointment);

      const serviceTypes = options?.onlyServiceTypeId
        ? await serviceTypeRepository.find({
            where: { serviceTypeId: options.onlyServiceTypeId, isActive: true },
          })
        : await serviceTypeRepository.find({ where: { isActive: true } });

      const created: MaintenanceReminder[] = [];

      for (const serviceType of serviceTypes) {
        const hasKm = Boolean(serviceType.recommendedIntervalKm);
        const hasMonths = Boolean(serviceType.recommendedIntervalMonths);
        if (!hasKm && !hasMonths) {
          continue;
        }

        const existingActive = await reminderRepository.findOne({
          where: {
            vehicleId,
            serviceTypeId: serviceType.serviceTypeId,
            status: In([ReminderStatus.PENDING, ReminderStatus.SENT]),
          },
        });
        if (existingActive) {
          continue;
        }

        const lastCompleted = await appointmentRepository.findOne({
          where: {
            vehicleId,
            serviceTypeId: serviceType.serviceTypeId,
            status: AppointmentStatus.COMPLETED,
          },
          order: { dateCompleted: 'DESC', appointmentId: 'DESC' },
        });

        const baseMileage =
          options?.referenceMileage ??
          lastCompleted?.odometerReading ??
          vehicle.currentMileage;
        const baseDate =
          options?.referenceDate ??
          lastCompleted?.dateCompleted ??
          lastCompleted?.scheduledEnd ??
          new Date();

        const reminderType =
          hasKm && hasMonths
            ? ReminderType.DATE_AND_MILEAGE
            : hasKm
              ? ReminderType.MILEAGE
              : ReminderType.DATE;

        const dueDate = hasMonths
          ? this.addMonthsToIsoDate(
              baseDate,
              serviceType.recommendedIntervalMonths!,
            )
          : null;
        const dueMileage = hasKm
          ? baseMileage + serviceType.recommendedIntervalKm!
          : null;

        const reminder = reminderRepository.create({
          vehicleId,
          serviceTypeId: serviceType.serviceTypeId,
          reminderType,
          dueDate,
          dueMileage,
          status: ReminderStatus.PENDING,
          notes: `Rule-based schedule from ${baseMileage.toLocaleString()} km (${baseDate.toISOString().slice(0, 10)}).`,
        });

        const saved = await reminderRepository.save(reminder);
        created.push(saved);
      }

      return {
        vehicleId,
        currentMileage: vehicle.currentMileage,
        createdCount: created.length,
        createdReminders: created,
      };
    });
  }

  async markMatchingRemindersCompleted(
    vehicleId: number,
    serviceTypeId: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      await manager.findOne(Vehicle, {
        where: { vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      const repository = manager.getRepository(MaintenanceReminder);
      const active = await repository.find({
        where: {
          vehicleId,
          serviceTypeId,
          status: In([ReminderStatus.PENDING, ReminderStatus.SENT]),
        },
      });
      if (active.length === 0) return;

      for (const reminder of active) {
        reminder.status = ReminderStatus.COMPLETED;
      }
      await repository.save(active);
    });
  }

  async findAll(
    query: QueryMaintenanceRemindersDto,
    currentUser: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.reminderRepository
      .createQueryBuilder('reminder')
      .leftJoinAndSelect('reminder.vehicle', 'vehicle')
      .leftJoinAndSelect('reminder.serviceType', 'serviceType');

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('vehicle.ownerUserId = :ownerUserId', {
        ownerUserId: currentUser.userId,
      });
    } else if (currentUser.role === UserRole.TECHNICIAN) {
      const assignedVehicleIds = await this.getAssignedVehicleIds(
        currentUser.technicianId,
      );
      if (assignedVehicleIds.length === 0) {
        return {
          data: [],
          meta: { total: 0, page, limit, totalPages: 1 },
        };
      }
      qb.andWhere('vehicle.vehicleId IN (:...assignedVehicleIds)', {
        assignedVehicleIds,
      });
    }

    if (query.vehicleId) {
      qb.andWhere('reminder.vehicleId = :vehicleId', {
        vehicleId: query.vehicleId,
      });
    }
    if (query.status) {
      qb.andWhere('reminder.status = :status', { status: query.status });
    }
    if (query.reminderType) {
      qb.andWhere('reminder.reminderType = :reminderType', {
        reminderType: query.reminderType,
      });
    }

    if (currentUser.role === UserRole.WORKSHOP_MANAGER) {
      qb.orderBy('reminder.reminderId', 'ASC');
    } else {
      qb.orderBy('reminder.dueDate', 'ASC')
        .addOrderBy('reminder.dueMileage', 'ASC');
    }
    qb
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const today = new Date().toISOString().slice(0, 10);

    const enriched = items.map((r) => {
      const mileageDue =
        r.dueMileage !== null &&
        r.vehicle &&
        r.vehicle.currentMileage >= r.dueMileage;
      const dateDue = r.dueDate !== null && r.dueDate <= today;
      return {
        ...r,
        isDue:
          (r.status === ReminderStatus.PENDING ||
            r.status === ReminderStatus.SENT) &&
          Boolean(mileageDue || dateDue),
      };
    });

    return {
      data: protectUserContacts(enriched, currentUser),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(reminderId: number, currentUser: AuthenticatedUser) {
    const reminder = await this.reminderRepository.findOne({
      where: { reminderId },
      relations: ['vehicle', 'serviceType'],
    });
    if (!reminder) {
      throw new NotFoundException(
        `Maintenance reminder #${reminderId} not found.`,
      );
    }

    if (
      currentUser.role === UserRole.CUSTOMER &&
      reminder.vehicle?.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException(
        'You can only view maintenance reminders for your own vehicles.',
      );
    }
    if (currentUser.role === UserRole.TECHNICIAN) {
      const assignedVehicleIds = await this.getAssignedVehicleIds(
        currentUser.technicianId,
      );
      if (!assignedVehicleIds.includes(reminder.vehicleId)) {
        throw new ForbiddenException(
          'You can only view reminders for vehicles assigned to you.',
        );
      }
    }

    return protectUserContacts(reminder, currentUser);
  }

  async update(
    reminderId: number,
    dto: UpdateMaintenanceReminderDto,
    currentUser: AuthenticatedUser,
  ) {
    const reminder = await this.findOne(reminderId, currentUser);

    if (currentUser.role === UserRole.CUSTOMER) {
      if (
        dto.status !== ReminderStatus.DISMISSED ||
        dto.reminderType !== undefined ||
        dto.dueDate !== undefined ||
        dto.dueMileage !== undefined
      ) {
        throw new ForbiddenException(
          'Customers may only dismiss their own maintenance reminders.',
        );
      }
      reminder.status = ReminderStatus.DISMISSED;
    } else {
      if (dto.reminderType !== undefined) {
        reminder.reminderType = dto.reminderType;
      }
      if (dto.dueDate !== undefined) {
        reminder.dueDate = dto.dueDate ? dto.dueDate.slice(0, 10) : null;
      }
      if (dto.dueMileage !== undefined) {
        reminder.dueMileage = dto.dueMileage ?? null;
      }
      if (dto.status !== undefined) {
        reminder.status = dto.status;
        if (dto.status === ReminderStatus.SENT && !reminder.notificationSentAt) {
          reminder.notificationSentAt = new Date();
        }
      }
      if (dto.notes !== undefined) {
        reminder.notes = dto.notes?.trim() || null;
      }
    }

    await this.reminderRepository.save(reminder);
    return this.findOne(reminderId, currentUser);
  }

  async remove(reminderId: number) {
    const reminder = await this.reminderRepository.findOne({
      where: { reminderId },
    });
    if (!reminder) {
      throw new NotFoundException(
        `Maintenance reminder #${reminderId} not found.`,
      );
    }
    await this.reminderRepository.remove(reminder);
  }

  async getVehicleMaintenanceHistory(
    vehicleId: number,
    currentUser: AuthenticatedUser,
  ) {
    const vehicle = await this.vehicleRepository.findOne({
      where: { vehicleId },
      relations: ['owner'],
    });
    if (!vehicle) {
      throw new NotFoundException(`Vehicle #${vehicleId} not found.`);
    }

    if (
      currentUser.role === UserRole.CUSTOMER &&
      vehicle.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException(
        'You can only view maintenance history for your own vehicles.',
      );
    }
    if (currentUser.role === UserRole.TECHNICIAN) {
      const assignedVehicleIds = await this.getAssignedVehicleIds(
        currentUser.technicianId,
      );
      if (!assignedVehicleIds.includes(vehicleId)) {
        throw new ForbiddenException(
          'You can only view history for vehicles assigned to you.',
        );
      }
    }

    const completedServices = await this.appointmentRepository.find({
      where: {
        vehicleId,
        status: AppointmentStatus.COMPLETED,
      },
      relations: [
        'serviceType',
        'technician',
        'technician.user',
        'appointmentItems',
        'appointmentItems.inventoryItem',
      ],
      order: { dateCompleted: 'DESC', scheduledStart: 'DESC' },
    });

    const reminders = await this.reminderRepository.find({
      where: { vehicleId },
      relations: ['serviceType'],
      order: { dueDate: 'ASC', dueMileage: 'ASC' },
    });

    return protectUserContacts(
      {
        vehicle,
        completedServices,
        reminders,
      },
      currentUser,
    );
  }
}
