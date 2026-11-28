import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  AppointmentStatus,
  TechnicianAvailability,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { QueryAppointmentsDto } from './dto/query-appointments.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { Appointment } from './entities/appointment.entity';

const APPOINTMENT_DETAIL_RELATIONS: string[] = [
  'customer',
  'vehicle',
  'serviceType',
  'technician',
  'technician.user',
  'appointmentItems',
  'appointmentItems.inventoryItem',
  'invoice',
];

@Injectable()
export class ReservationsService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(ServiceType)
    private readonly serviceTypeRepository: Repository<ServiceType>,
    @InjectRepository(Technician)
    private readonly technicianRepository: Repository<Technician>,
    private readonly dataSource: DataSource,
  ) {}

  private parseAndValidateStart(scheduledStartStr: string): Date {
    const start = new Date(scheduledStartStr);
    if (Number.isNaN(start.getTime())) {
      throw new BadRequestException('Invalid scheduledStart date/time.');
    }
    if (start.getTime() < Date.now() - 60_000) {
      throw new BadRequestException(
        'Appointment scheduledStart cannot be in the past.',
      );
    }
    return start;
  }

  private computeEnd(start: Date, durationMinutes: number): Date {
    return new Date(start.getTime() + durationMinutes * 60_000);
  }

  private timeToMinutes(value: string | null): number | null {
    if (!value) {
      return null;
    }
    const [hours, minutes, seconds] = value.split(':').map(Number);
    if (
      !Number.isFinite(hours) ||
      !Number.isFinite(minutes) ||
      !Number.isFinite(seconds)
    ) {
      return null;
    }
    return hours * 60 + minutes + seconds / 60;
  }

  private dateToMinutes(value: Date): number {
    return (
      value.getUTCHours() * 60 +
      value.getUTCMinutes() +
      value.getUTCSeconds() / 60
    );
  }

  private assertTechnicianShift(
    technician: Technician,
    start: Date,
    end: Date,
  ) {
    const shiftStart = this.timeToMinutes(technician.shiftStart);
    const shiftEnd = this.timeToMinutes(technician.shiftEnd);
    if (shiftStart === null || shiftEnd === null || shiftEnd <= shiftStart) {
      return;
    }
    const appointmentStart = this.dateToMinutes(start);
    const appointmentEnd = this.dateToMinutes(end);
    if (appointmentStart < shiftStart || appointmentEnd > shiftEnd) {
      const label = technician.user?.fullName ?? `#${technician.technicianId}`;
      throw new ConflictException(
        `Technician ${label} is only available from ${technician.shiftStart} to ${technician.shiftEnd}.`,
      );
    }
  }

  private async ensureNoVehicleOverlap(
    vehicleId: number,
    start: Date,
    end: Date,
    excludeAppointmentId?: number,
    manager?: EntityManager,
  ) {
    const repository = manager
      ? manager.getRepository(Appointment)
      : this.appointmentRepository;
    const qb = repository
      .createQueryBuilder('appt')
      .where('appt.vehicleId = :vehicleId', { vehicleId })
      .andWhere('appt.status != :cancelled', {
        cancelled: AppointmentStatus.CANCELLED,
      })
      .andWhere('appt.scheduledStart < :end', { end })
      .andWhere('appt.scheduledEnd > :start', { start });

    if (excludeAppointmentId) {
      qb.andWhere('appt.appointmentId != :excludeId', {
        excludeId: excludeAppointmentId,
      });
    }

    const conflicting = await qb.getOne();
    if (conflicting) {
      throw new ConflictException(
        'This vehicle already has an overlapping appointment in the selected time window.',
      );
    }
  }

  private async ensureTechnicianAvailable(
    technicianId: number,
    start: Date,
    end: Date,
    excludeAppointmentId?: number,
    manager?: EntityManager,
  ): Promise<Technician> {
    const tech = manager
      ? await manager.findOne(Technician, {
          where: { technicianId },
          relations: ['user'],
          lock: { mode: 'pessimistic_write' },
        })
      : await this.technicianRepository.findOne({
          where: { technicianId },
          relations: ['user'],
        });
    if (!tech) {
      throw new NotFoundException(`Technician #${technicianId} not found.`);
    }
    if (tech.availabilityStatus === TechnicianAvailability.UNAVAILABLE) {
      throw new ConflictException(
        `Technician ${tech.user?.fullName ?? '#' + technicianId} is currently unavailable.`,
      );
    }
    this.assertTechnicianShift(tech, start, end);

    const repository = manager
      ? manager.getRepository(Appointment)
      : this.appointmentRepository;
    const qb = repository
      .createQueryBuilder('appt')
      .where('appt.technicianId = :technicianId', { technicianId })
      .andWhere('appt.status != :cancelled', {
        cancelled: AppointmentStatus.CANCELLED,
      })
      .andWhere('appt.scheduledStart < :end', { end })
      .andWhere('appt.scheduledEnd > :start', { start });

    if (excludeAppointmentId) {
      qb.andWhere('appt.appointmentId != :excludeId', {
        excludeId: excludeAppointmentId,
      });
    }

    const overlap = await qb.getOne();
    if (overlap) {
      throw new ConflictException(
        'The selected time conflicts with an existing booking or technician schedule.',
      );
    }

    return tech;
  }

  async checkAvailability(dto: CheckAvailabilityDto) {
    const serviceType = await this.serviceTypeRepository.findOne({
      where: { serviceTypeId: dto.serviceTypeId },
    });
    if (!serviceType || !serviceType.isActive) {
      throw new NotFoundException(
        `Active service type #${dto.serviceTypeId} not found.`,
      );
    }

    const start = this.parseAndValidateStart(dto.scheduledStart);
    const end = this.computeEnd(start, serviceType.estimatedDuration);

    if (dto.technicianId) {
      try {
        const tech = await this.ensureTechnicianAvailable(
          dto.technicianId,
          start,
          end,
        );
        return {
          available: true,
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
          estimatedDurationMinutes: serviceType.estimatedDuration,
          technicians: [
            {
              technicianId: tech.technicianId,
              fullName: tech.user?.fullName,
              specialization: tech.specialization,
            },
          ],
        };
      } catch {
        return {
          available: false,
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
          estimatedDurationMinutes: serviceType.estimatedDuration,
          technicians: [],
        };
      }
    }

    const activeTechnicians = await this.technicianRepository.find({
      where: { availabilityStatus: TechnicianAvailability.AVAILABLE },
      relations: ['user'],
    });

    const overlappingTechRows = await this.appointmentRepository
      .createQueryBuilder('appt')
      .select('DISTINCT appt.technicianId', 'technicianId')
      .where('appt.technicianId IS NOT NULL')
      .andWhere('appt.status != :cancelled', {
        cancelled: AppointmentStatus.CANCELLED,
      })
      .andWhere('appt.scheduledStart < :end', { end })
      .andWhere('appt.scheduledEnd > :start', { start })
      .getRawMany<{ technicianId: number }>();

    const busyIds = new Set(
      overlappingTechRows.map((r) => Number(r.technicianId)),
    );
    const freeTechnicians = activeTechnicians.filter((technician) => {
      if (busyIds.has(technician.technicianId)) {
        return false;
      }
      try {
        this.assertTechnicianShift(technician, start, end);
        return true;
      } catch {
        return false;
      }
    });

    return {
      available: freeTechnicians.length > 0,
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
      estimatedDurationMinutes: serviceType.estimatedDuration,
      technicians: freeTechnicians.map((t) => ({
        technicianId: t.technicianId,
        fullName: t.user?.fullName,
        specialization: t.specialization,
      })),
    };
  }

  async create(dto: CreateAppointmentDto, currentUser: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const vehicle = await manager.findOne(Vehicle, {
        where: { vehicleId: dto.vehicleId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!vehicle) {
        throw new NotFoundException(`Vehicle #${dto.vehicleId} not found.`);
      }

      if (
        currentUser.role === UserRole.CUSTOMER &&
        vehicle.ownerUserId !== currentUser.userId
      ) {
        throw new ForbiddenException(
          'Customers can only reserve appointments for their own registered vehicles.',
        );
      }

      const serviceType = await manager.findOne(ServiceType, {
        where: { serviceTypeId: dto.serviceTypeId },
      });
      if (!serviceType) {
        throw new NotFoundException(
          `Service type #${dto.serviceTypeId} not found.`,
        );
      }
      if (!serviceType.isActive) {
        throw new BadRequestException(
          `Service type "${serviceType.serviceName}" is currently inactive.`,
        );
      }

      const start = this.parseAndValidateStart(dto.scheduledStart);
      const end = this.computeEnd(start, serviceType.estimatedDuration);

      await this.ensureNoVehicleOverlap(
        vehicle.vehicleId,
        start,
        end,
        undefined,
        manager,
      );

      let technicianId: number | null = null;
      if (dto.technicianId !== undefined) {
        if (currentUser.role !== UserRole.WORKSHOP_MANAGER) {
          throw new ForbiddenException(
            'Only a Workshop Manager may assign technicians directly.',
          );
        }
        await this.ensureTechnicianAvailable(
          dto.technicianId,
          start,
          end,
          undefined,
          manager,
        );
        technicianId = dto.technicianId;
      }

      const appointment = manager.create(Appointment, {
        customerUserId: vehicle.ownerUserId,
        vehicleId: vehicle.vehicleId,
        serviceTypeId: serviceType.serviceTypeId,
        technicianId,
        scheduledStart: start,
        scheduledEnd: end,
        status: technicianId
          ? AppointmentStatus.CONFIRMED
          : AppointmentStatus.PENDING,
        customerNotes: dto.customerNotes?.trim() || null,
      });

      const saved = await manager.save(Appointment, appointment);
      const full = await manager.findOne(Appointment, {
        where: { appointmentId: saved.appointmentId },
        relations: APPOINTMENT_DETAIL_RELATIONS,
      });
      return protectUserContacts(full!, currentUser);
    });
  }

  async findAll(query: QueryAppointmentsDto, currentUser: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.appointmentRepository
      .createQueryBuilder('appt')
      .leftJoinAndSelect('appt.customer', 'customer')
      .leftJoinAndSelect('appt.vehicle', 'vehicle')
      .leftJoinAndSelect('appt.serviceType', 'serviceType')
      .leftJoinAndSelect('appt.technician', 'technician')
      .leftJoinAndSelect('technician.user', 'technicianUser')
      .leftJoinAndSelect('appt.invoice', 'invoice');

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('appt.customerUserId = :customerUserId', {
        customerUserId: currentUser.userId,
      });
    } else if (currentUser.role === UserRole.TECHNICIAN) {
      if (!currentUser.technicianId) {
        return {
          data: [],
          meta: { total: 0, page, limit, totalPages: 1 },
        };
      }
      qb.andWhere('appt.technicianId = :techId', {
        techId: currentUser.technicianId,
      });
    } else if (query.technicianId) {
      qb.andWhere('appt.technicianId = :techId', {
        techId: query.technicianId,
      });
    }

    if (query.status) {
      qb.andWhere('appt.status = :status', { status: query.status });
    }
    if (query.vehicleId) {
      qb.andWhere('appt.vehicleId = :vehicleId', {
        vehicleId: query.vehicleId,
      });
    }
    if (query.from) {
      qb.andWhere('appt.scheduledStart >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('appt.scheduledStart <= :to', { to: new Date(query.to) });
    }

    qb.orderBy('appt.scheduledStart', 'DESC')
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

  private assertAppointmentAccess(
    appt: Appointment,
    currentUser: AuthenticatedUser,
  ) {
    if (
      currentUser.role === UserRole.CUSTOMER &&
      appt.customerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException(
        'You do not have permission to view this appointment.',
      );
    }
    if (
      currentUser.role === UserRole.TECHNICIAN &&
      appt.technicianId !== currentUser.technicianId
    ) {
      throw new ForbiddenException(
        'Technicians may only view appointments assigned to them.',
      );
    }
  }

  async findOne(appointmentId: number, currentUser: AuthenticatedUser) {
    const appt = await this.appointmentRepository.findOne({
      where: { appointmentId },
      relations: APPOINTMENT_DETAIL_RELATIONS,
    });
    if (!appt) {
      throw new NotFoundException(`Appointment #${appointmentId} not found.`);
    }

    this.assertAppointmentAccess(appt, currentUser);
    return protectUserContacts(appt, currentUser);
  }

  async update(
    appointmentId: number,
    dto: UpdateAppointmentDto,
    currentUser: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: ['serviceType', 'invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(`Appointment #${appointmentId} not found.`);
      }

      this.assertAppointmentAccess(appt, currentUser);

      if (
        appt.status === AppointmentStatus.COMPLETED ||
        appt.status === AppointmentStatus.CANCELLED
      ) {
        throw new ConflictException(
          `Appointment #${appointmentId} is already ${appt.status} and cannot be modified.`,
        );
      }

      const isManager = currentUser.role === UserRole.WORKSHOP_MANAGER;

      if (dto.status === AppointmentStatus.COMPLETED) {
        throw new BadRequestException(
          'Completion must be recorded through the service workflow.',
        );
      }
      if (
        dto.status === AppointmentStatus.CANCELLED &&
        appt.serviceProgress !== null
      ) {
        throw new ConflictException(
          'Appointments with service progress cannot be cancelled; use the service workflow.',
        );
      }

      if (!isManager) {
        if (currentUser.role !== UserRole.CUSTOMER) {
          throw new ForbiddenException(
            'Use the vehicle-services endpoint to update repair progress.',
          );
        }

        if (dto.technicianId !== undefined) {
          throw new ForbiddenException(
            'Customers cannot assign or change technicians.',
          );
        }
        if (
          dto.status !== undefined &&
          dto.status !== AppointmentStatus.CANCELLED
        ) {
          throw new ForbiddenException(
            'Customers may only cancel their own appointments.',
          );
        }
        if (
          appt.status === AppointmentStatus.CONFIRMED &&
          (dto.serviceTypeId !== undefined ||
            dto.scheduledStart !== undefined ||
            dto.customerNotes !== undefined)
        ) {
          throw new ForbiddenException(
            'A confirmed appointment can only be cancelled by the customer.',
          );
        }
      }

      let nextServiceType = appt.serviceType;
      if (
        dto.serviceTypeId !== undefined &&
        dto.serviceTypeId !== appt.serviceTypeId
      ) {
        const foundService = await manager.findOne(ServiceType, {
          where: { serviceTypeId: dto.serviceTypeId },
        });
        if (!foundService || !foundService.isActive) {
          throw new NotFoundException(
            `Active service type #${dto.serviceTypeId} not found.`,
          );
        }
        nextServiceType = foundService;
        appt.serviceTypeId = foundService.serviceTypeId;
      }

      let nextStart = appt.scheduledStart;
      let nextEnd = appt.scheduledEnd;
      if (dto.scheduledStart !== undefined || dto.serviceTypeId !== undefined) {
        nextStart = dto.scheduledStart
          ? this.parseAndValidateStart(dto.scheduledStart)
          : appt.scheduledStart;
        nextEnd = this.computeEnd(nextStart, nextServiceType.estimatedDuration);
        await this.ensureNoVehicleOverlap(
          appt.vehicleId,
          nextStart,
          nextEnd,
          appt.appointmentId,
          manager,
        );
        appt.scheduledStart = nextStart;
        appt.scheduledEnd = nextEnd;
      }

      if (isManager && dto.technicianId !== undefined) {
        if (dto.technicianId === null) {
          appt.technicianId = null;
        } else {
          await this.ensureTechnicianAvailable(
            dto.technicianId,
            nextStart,
            nextEnd,
            appt.appointmentId,
            manager,
          );
          appt.technicianId = dto.technicianId;
          if (
            appt.status === AppointmentStatus.PENDING &&
            dto.status === undefined
          ) {
            appt.status = AppointmentStatus.CONFIRMED;
          }
        }
      } else if (
        appt.technicianId &&
        (dto.scheduledStart !== undefined || dto.serviceTypeId !== undefined)
      ) {
        await this.ensureTechnicianAvailable(
          appt.technicianId,
          nextStart,
          nextEnd,
          appt.appointmentId,
          manager,
        );
      }

      if (dto.customerNotes !== undefined) {
        appt.customerNotes = dto.customerNotes?.trim() || null;
      }
      if (dto.status !== undefined) {
        appt.status = dto.status;
      }

      await manager.save(Appointment, appt);
      const full = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: APPOINTMENT_DETAIL_RELATIONS,
      });
      return protectUserContacts(full!, currentUser);
    });
  }

  async remove(appointmentId: number, currentUser: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId },
        relations: ['invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(`Appointment #${appointmentId} not found.`);
      }

      this.assertAppointmentAccess(appt, currentUser);

      if (
        currentUser.role === UserRole.CUSTOMER &&
        appt.status !== AppointmentStatus.PENDING
      ) {
        throw new ConflictException(
          'Customers may only delete pending appointments. Cancel confirmed bookings instead.',
        );
      }
      if (appt.serviceProgress !== null || appt.invoice) {
        throw new ConflictException(
          'Appointments with service progress or an invoice cannot be deleted.',
        );
      }
      await manager.remove(Appointment, appt);
    });
  }
}
