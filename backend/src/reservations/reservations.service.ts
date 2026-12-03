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
import { DaySlotsDto } from './dto/day-slots.dto';
import { QueryAppointmentsDto } from './dto/query-appointments.dto';
import { ScheduleRangeDto } from './dto/schedule-range.dto';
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
const BLOCKING_STATUSES = [
  AppointmentStatus.PENDING,
  AppointmentStatus.CONFIRMED,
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
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Manila',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(value);
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
    return part('hour') * 60 + part('minute') + part('second') / 60;
  }

  private isWithinTechnicianShift(
    technician: Technician,
    start: Date,
    end: Date,
  ): boolean {
    const shiftStart = this.timeToMinutes(technician.shiftStart);
    const shiftEnd = this.timeToMinutes(technician.shiftEnd);
    if (shiftStart === null || shiftEnd === null || shiftEnd <= shiftStart) {
      return false;
    }
    return this.dateToMinutes(start) >= shiftStart && this.dateToMinutes(end) <= shiftEnd;
  }

  private async getBlockingAppointments(
    start: Date,
    end: Date,
    manager?: EntityManager,
    excludeAppointmentId?: number,
  ) {
    const repository = manager
      ? manager.getRepository(Appointment)
      : this.appointmentRepository;
    const qb = repository
      .createQueryBuilder('appt')
      .select('appt.appointmentId', 'appointmentId')
      .addSelect('appt.technicianId', 'technicianId')
      .addSelect('appt.vehicleId', 'vehicleId')
      .addSelect('appt.scheduledStart', 'scheduledStart')
      .addSelect('appt.scheduledEnd', 'scheduledEnd')
      .where('appt.status IN (:...statuses)', { statuses: BLOCKING_STATUSES })
      .andWhere('appt.scheduledStart < :end', { end })
      .andWhere('appt.scheduledEnd > :start', { start });
    if (excludeAppointmentId) {
      qb.andWhere('appt.appointmentId != :excludeId', {
        excludeId: excludeAppointmentId,
      });
    }
    if (manager) qb.setLock('pessimistic_write');
    return qb.getRawMany<{
      appointmentId: number;
      technicianId: number | null;
      vehicleId: number;
      scheduledStart: Date | string;
      scheduledEnd: Date | string;
    }>();
  }

  private async getEligibleTechnicians(
    start: Date,
    end: Date,
    manager: EntityManager,
    excludeAppointmentId?: number,
  ) {
    const technicians = await this.lockAvailableTechnicians(manager);

    const overlapping = await this.getBlockingAppointments(
      start,
      end,
      manager,
      excludeAppointmentId,
    );
    const busyTechnicianIds = new Set(
      overlapping
        .filter((appointment) => appointment.technicianId !== null)
        .map((appointment) => Number(appointment.technicianId)),
    );
    const unassignedCapacity = overlapping.filter(
      (appointment) => appointment.technicianId === null,
    ).length;
    const freeTechnicians = technicians.filter(
      (technician) =>
        this.isWithinTechnicianShift(technician, start, end) &&
        !busyTechnicianIds.has(technician.technicianId),
    );
    return freeTechnicians.slice(unassignedCapacity);
  }

  private async lockAvailableTechnicians(manager: EntityManager) {
    return manager
      .getRepository(Technician)
      .createQueryBuilder('technician')
      .where('technician.availabilityStatus = :availability', {
        availability: TechnicianAvailability.AVAILABLE,
      })
      .orderBy('technician.technicianId', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
  }

  async getSchedule(query: ScheduleRangeDto) {
    const from = new Date(query.from);
    const to = new Date(query.to);
    if (to <= from) {
      throw new BadRequestException('Schedule range end must be after its start.');
    }
    if (to.getTime() - from.getTime() > 93 * 24 * 60 * 60 * 1000) {
      throw new BadRequestException('Schedule range cannot exceed 93 days.');
    }

    const rows = await this.appointmentRepository
      .createQueryBuilder('appt')
      .select('appt.scheduledStart', 'scheduledStart')
      .addSelect('appt.scheduledEnd', 'scheduledEnd')
      .addSelect('appt.status', 'status')
      .where('appt.status IN (:...statuses)', { statuses: BLOCKING_STATUSES })
      .andWhere('appt.scheduledStart < :to', { to })
      .andWhere('appt.scheduledEnd > :from', { from })
      .orderBy('appt.scheduledStart', 'ASC')
      .getRawMany<{
        scheduledStart: Date | string;
        scheduledEnd: Date | string;
        status: AppointmentStatus;
      }>();

    return rows.map((row) => ({
      scheduledStart: new Date(row.scheduledStart).toISOString(),
      scheduledEnd: new Date(row.scheduledEnd).toISOString(),
      status: row.status,
    }));
  }

  async getDaySlots(query: DaySlotsDto, currentUser: AuthenticatedUser) {
    const serviceType = await this.serviceTypeRepository.findOne({
      where: { serviceTypeId: query.serviceTypeId, isActive: true },
    });
    if (!serviceType) {
      throw new NotFoundException(`Active service type #${query.serviceTypeId} not found.`);
    }

    const day = query.date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      throw new BadRequestException('date must use YYYY-MM-DD format.');
    }
    const dayStart = new Date(`${day}T00:00:00+08:00`);
    const [year, month, dateOfMonth] = day.split('-').map(Number);
    if (
      Number.isNaN(dayStart.getTime()) ||
      month < 1 ||
      month > 12 ||
      dateOfMonth < 1 ||
      dateOfMonth > new Date(Date.UTC(year, month, 0)).getUTCDate()
    ) {
      throw new BadRequestException('Invalid calendar date.');
    }
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    if (dayEnd.getTime() <= Date.now()) return [];

    if (query.vehicleId && currentUser.role === UserRole.CUSTOMER) {
      const vehicle = await this.vehicleRepository.findOne({
        where: { vehicleId: query.vehicleId },
        select: { vehicleId: true, ownerUserId: true },
      });
      if (!vehicle || vehicle.ownerUserId !== currentUser.userId) {
        throw new ForbiddenException(
          'Customers can only check availability for their own vehicles.',
        );
      }
    }

    const technicians = await this.technicianRepository.find({
      where: { availabilityStatus: TechnicianAvailability.AVAILABLE },
    });
    const configuredShifts = technicians
      .map((technician) => ({
        technician,
        start: this.timeToMinutes(technician.shiftStart),
        end: this.timeToMinutes(technician.shiftEnd),
      }))
      .filter(
        (shift): shift is { technician: Technician; start: number; end: number } =>
          shift.start !== null && shift.end !== null && shift.end > shift.start,
      );
    if (configuredShifts.length === 0) return [];

    const overlapping = await this.getBlockingAppointments(dayStart, dayEnd);
    const opening = Math.ceil(
      Math.min(...configuredShifts.map((shift) => shift.start)) / 30,
    ) * 30;
    const closing = Math.max(...configuredShifts.map((shift) => shift.end));
    const slots: Array<{
      scheduledStart: string;
      scheduledEnd: string;
      available: boolean;
      reason: 'AVAILABLE' | 'BOOKED' | 'OUTSIDE_HOURS';
    }> = [];

    for (
      let startMinutes = opening;
      startMinutes + serviceType.estimatedDuration <= closing;
      startMinutes += 30
    ) {
      const start = new Date(
        `${day}T${String(Math.floor(startMinutes / 60)).padStart(2, '0')}:${String(
          startMinutes % 60,
        ).padStart(2, '0')}:00+08:00`,
      );
      const end = this.computeEnd(start, serviceType.estimatedDuration);
      if (start.getTime() <= Date.now()) continue;

      const overlappingSlot = overlapping.filter((appointment) => {
        const existingStart = new Date(appointment.scheduledStart).getTime();
        const existingEnd = new Date(appointment.scheduledEnd).getTime();
        return start.getTime() < existingEnd && end.getTime() > existingStart;
      });
      const busyTechnicianIds = new Set(
        overlappingSlot
          .filter((appointment) => appointment.technicianId !== null)
          .map((appointment) => Number(appointment.technicianId)),
      );
      const unassignedCapacity = overlappingSlot.filter(
        (appointment) => appointment.technicianId === null,
      ).length;
      const freeTechnicianCount = configuredShifts.filter(
        ({ technician, start: shiftStart, end: shiftEnd }) =>
          startMinutes >= shiftStart &&
          startMinutes + serviceType.estimatedDuration <= shiftEnd &&
          !busyTechnicianIds.has(technician.technicianId),
      ).length;
      const vehicleBusy = Boolean(
        query.vehicleId &&
          overlappingSlot.some(
            (appointment) => Number(appointment.vehicleId) === query.vehicleId,
          ),
      );
      const technicianOnShift = configuredShifts.some(
        ({ start: shiftStart, end: shiftEnd }) =>
          startMinutes >= shiftStart &&
          startMinutes + serviceType.estimatedDuration <= shiftEnd,
      );
      const available =
        !vehicleBusy && technicianOnShift && freeTechnicianCount > unassignedCapacity;

      slots.push({
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        available,
        reason: available
          ? 'AVAILABLE'
          : technicianOnShift || vehicleBusy || unassignedCapacity > 0
            ? 'BOOKED'
            : 'OUTSIDE_HOURS',
      });
    }
    return slots;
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
      .andWhere('appt.status IN (:...statuses)', { statuses: BLOCKING_STATUSES })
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

    const activeTechnicians = await this.technicianRepository.find({
      where: { availabilityStatus: TechnicianAvailability.AVAILABLE },
      relations: ['user'],
    });

    const overlapping = await this.getBlockingAppointments(start, end);
    const busyIds = new Set(
      overlapping
        .filter((appointment) => appointment.technicianId !== null)
        .map((appointment) => Number(appointment.technicianId)),
    );
    const unassignedCapacity = overlapping.filter(
      (appointment) => appointment.technicianId === null,
    ).length;
    const freeTechnicians = activeTechnicians
      .filter(
        (technician) =>
          this.isWithinTechnicianShift(technician, start, end) &&
          !busyIds.has(technician.technicianId),
      );
    const capacityAvailable = freeTechnicians.length > unassignedCapacity;
    const availableTechnicians = freeTechnicians.slice(unassignedCapacity);
    if (dto.technicianId) {
      const chosenTech = freeTechnicians.find(
        (technician) => technician.technicianId === dto.technicianId,
      );
      const available = Boolean(chosenTech && capacityAvailable);
      return {
        available,
        scheduledStart: start.toISOString(),
        scheduledEnd: end.toISOString(),
        estimatedDurationMinutes: serviceType.estimatedDuration,
        technicians:
          available && chosenTech
            ? [{
                technicianId: chosenTech.technicianId,
                fullName: chosenTech.user?.fullName,
                specialization: chosenTech.specialization,
              }]
            : [],
      };
    }

    return {
      available: availableTechnicians.length > 0,
      scheduledStart: start.toISOString(),
      scheduledEnd: end.toISOString(),
      estimatedDurationMinutes: serviceType.estimatedDuration,
      technicians: availableTechnicians.map((t) => ({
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

      if (
        dto.technicianId !== undefined &&
        currentUser.role !== UserRole.WORKSHOP_MANAGER
      ) {
        throw new ForbiddenException(
          'Only a Workshop Manager may assign technicians directly.',
        );
      }

      await this.ensureNoVehicleOverlap(
        vehicle.vehicleId,
        start,
        end,
        undefined,
        manager,
      );

      let technicianId: number | null = null;
      const eligibleTechnicians = await this.getEligibleTechnicians(
        start,
        end,
        manager,
      );
      if (dto.technicianId !== undefined) {
        if (!eligibleTechnicians.some((tech) => tech.technicianId === dto.technicianId)) {
          throw new ConflictException(
            'The selected technician or time slot is no longer available.',
          );
        }
        technicianId = dto.technicianId;
      } else if (currentUser.role === UserRole.CUSTOMER) {
        if (eligibleTechnicians.length === 0) {
          throw new ConflictException(
            'This appointment slot is no longer available. Please select another available time.',
          );
        }
        technicianId = eligibleTechnicians[0].technicianId;
      } else if (eligibleTechnicians.length === 0) {
        throw new ConflictException(
          'No technician capacity is available for the selected time.',
        );
      }

      const appointment = manager.create(Appointment, {
        customerUserId: vehicle.ownerUserId,
        vehicleId: vehicle.vehicleId,
        serviceTypeId: serviceType.serviceTypeId,
        serviceNameSnapshot: serviceType.serviceName,
        serviceDescriptionSnapshot: serviceType.description,
        estimatedDurationSnapshot: serviceType.estimatedDuration,
        basePriceSnapshot: serviceType.basePrice,
        technicianId,
        scheduledStart: start,
        scheduledEnd: end,
        status: AppointmentStatus.PENDING,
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
      if (
        dto.scheduledStart !== undefined ||
        dto.serviceTypeId !== undefined ||
        dto.technicianId !== undefined ||
        dto.status === AppointmentStatus.CANCELLED
      ) {
        await this.lockAvailableTechnicians(manager);
      }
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

      if (
        isManager &&
        appt.status === AppointmentStatus.CONFIRMED &&
        appt.technicianId !== null &&
        dto.technicianId !== undefined
      ) {
        throw new ConflictException(
          'A confirmed reservation with an assigned technician cannot be reassigned or unassigned.',
        );
      }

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
        appt.serviceNameSnapshot = foundService.serviceName;
        appt.serviceDescriptionSnapshot = foundService.description;
        appt.estimatedDurationSnapshot = foundService.estimatedDuration;
        appt.basePriceSnapshot = foundService.basePrice;
      }

      let nextStart = appt.scheduledStart;
      let nextEnd = appt.scheduledEnd;
      const scheduleChanged =
        dto.scheduledStart !== undefined || dto.serviceTypeId !== undefined;
      if (scheduleChanged) {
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

      const selectedTechnician =
        isManager && dto.technicianId !== undefined && dto.technicianId !== null
          ? dto.technicianId
          : appt.technicianId;
      const assignmentChanged =
        isManager && dto.technicianId !== undefined && dto.technicianId !== null;
      if (scheduleChanged || assignmentChanged) {
        const eligibleTechnicians = await this.getEligibleTechnicians(
          nextStart,
          nextEnd,
          manager,
          appt.appointmentId,
        );
        if (
          eligibleTechnicians.length === 0 ||
          (selectedTechnician !== null &&
            !eligibleTechnicians.some(
              (technician) => technician.technicianId === selectedTechnician,
            ))
        ) {
          throw new ConflictException(
            'This appointment slot is no longer available. Please select another available time.',
          );
        }
      }

      if (isManager && dto.technicianId !== undefined) {
        if (dto.technicianId === null) {
          appt.technicianId = null;
        } else {
          appt.technicianId = dto.technicianId;
        }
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
