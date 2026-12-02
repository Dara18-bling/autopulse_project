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
  AccountStatus,
  AppointmentStatus,
  TechnicianAvailability,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { Appointment } from '../reservations/entities/appointment.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { CreateTechnicianDto } from './dto/create-technician.dto';
import { QueryTechniciansDto } from './dto/query-technicians.dto';
import { UpdateTechnicianDto } from './dto/update-technician.dto';
import { Technician } from './entities/technician.entity';

@Injectable()
export class TechniciansService {
  constructor(
    @InjectRepository(Technician)
    private readonly technicianRepository: Repository<Technician>,
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateTechnicianDto) {
    if (dto.shiftStart && dto.shiftEnd && dto.shiftStart >= dto.shiftEnd) {
      throw new BadRequestException('shiftEnd must be later than shiftStart.');
    }

    return this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(UserAccount, {
        where: { userId: dto.userId },
      });
      if (!user) {
        throw new NotFoundException(`User account #${dto.userId} not found.`);
      }

      const existing = await manager.findOne(Technician, {
        where: { userId: dto.userId },
      });
      if (existing) {
        throw new ConflictException(
          `User #${dto.userId} already has a technician profile.`,
        );
      }

      if (
        user.role === UserRole.WORKSHOP_MANAGER &&
        user.accountStatus === AccountStatus.ACTIVE
      ) {
        const activeManagerCount = await manager.count(UserAccount, {
          where: {
            role: UserRole.WORKSHOP_MANAGER,
            accountStatus: AccountStatus.ACTIVE,
          },
        });
        if (activeManagerCount <= 1) {
          throw new ConflictException(
            'At least one active workshop manager must remain.',
          );
        }
      }

      if (user.role !== UserRole.TECHNICIAN) {
        user.role = UserRole.TECHNICIAN;
        await manager.save(UserAccount, user);
      }

      const tech = manager.create(Technician, {
        userId: dto.userId,
        specialization: dto.specialization.trim(),
        availabilityStatus:
          dto.availabilityStatus ?? TechnicianAvailability.AVAILABLE,
        hireDate: dto.hireDate ?? null,
        shiftStart: dto.shiftStart ?? null,
        shiftEnd: dto.shiftEnd ?? null,
      });

      const saved = await manager.save(Technician, tech);
      return manager.findOne(Technician, {
        where: { technicianId: saved.technicianId },
        relations: ['user'],
      });
    });
  }

  async findAll(
    query: QueryTechniciansDto,
    currentUser?: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.technicianRepository
      .createQueryBuilder('tech')
      .leftJoinAndSelect('tech.user', 'user');

    if (query.availabilityStatus) {
      qb.andWhere('tech.availabilityStatus = :availabilityStatus', {
        availabilityStatus: query.availabilityStatus,
      });
    }

    if (query.specialization?.trim()) {
      qb.andWhere('tech.specialization LIKE :spec', {
        spec: `%${query.specialization.trim()}%`,
      });
    }

    qb.orderBy('tech.technicianId', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data: currentUser ? protectUserContacts(data, currentUser) : data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(technicianId: number, currentUser?: AuthenticatedUser) {
    const tech = await this.technicianRepository.findOne({
      where: { technicianId },
      relations: ['user'],
    });
    if (!tech) {
      throw new NotFoundException(`Technician #${technicianId} not found.`);
    }
    return currentUser ? protectUserContacts(tech, currentUser) : tech;
  }

  async getAvailability(technicianId: number, dateStr?: string) {
    const tech = await this.findOne(technicianId);
    const targetDate = dateStr || new Date().toISOString().slice(0, 10);

    const dayStart = new Date(`${targetDate}T00:00:00.000Z`);
    const dayEnd = new Date(`${targetDate}T23:59:59.999Z`);
    if (Number.isNaN(dayStart.getTime())) {
      throw new BadRequestException('Invalid date parameter. Use YYYY-MM-DD.');
    }

    const scheduledAppointments = await this.appointmentRepository
      .createQueryBuilder('appt')
      .where('appt.technicianId = :technicianId', { technicianId })
      .andWhere('appt.status != :cancelled', {
        cancelled: AppointmentStatus.CANCELLED,
      })
      .andWhere('appt.scheduledStart >= :dayStart', { dayStart })
      .andWhere('appt.scheduledStart <= :dayEnd', { dayEnd })
      .orderBy('appt.scheduledStart', 'ASC')
      .select([
        'appt.appointmentId',
        'appt.scheduledStart',
        'appt.scheduledEnd',
        'appt.status',
      ])
      .getMany();

    return {
      technicianId: tech.technicianId,
      fullName: tech.user?.fullName,
      availabilityStatus: tech.availabilityStatus,
      shiftStart: tech.shiftStart,
      shiftEnd: tech.shiftEnd,
      date: targetDate,
      bookedSlots: scheduledAppointments,
    };
  }

  async update(
    technicianId: number,
    dto: UpdateTechnicianDto,
    currentUser: AuthenticatedUser,
  ) {
    const tech = await this.findOne(technicianId);
    const isManager = currentUser.role === UserRole.WORKSHOP_MANAGER;

    if (!isManager) {
      if (tech.userId !== currentUser.userId) {
        throw new ForbiddenException(
          'You do not have permission to modify this technician profile.',
        );
      }
      const forbiddenFields =
        dto.userId !== undefined ||
        dto.specialization !== undefined ||
        dto.hireDate !== undefined ||
        dto.shiftStart !== undefined ||
        dto.shiftEnd !== undefined;
      if (forbiddenFields) {
        throw new ForbiddenException(
          'Technicians may only update their own availability status.',
        );
      }
    }

    const nextShiftStart = dto.shiftStart ?? tech.shiftStart;
    const nextShiftEnd = dto.shiftEnd ?? tech.shiftEnd;
    if (nextShiftStart && nextShiftEnd && nextShiftStart >= nextShiftEnd) {
      throw new BadRequestException('shiftEnd must be later than shiftStart.');
    }

    if (dto.specialization !== undefined) {
      tech.specialization = dto.specialization.trim();
    }
    if (dto.availabilityStatus !== undefined) {
      tech.availabilityStatus = dto.availabilityStatus;
    }
    if (dto.hireDate !== undefined) {
      tech.hireDate = dto.hireDate;
    }
    if (dto.shiftStart !== undefined) {
      tech.shiftStart = dto.shiftStart;
    }
    if (dto.shiftEnd !== undefined) {
      tech.shiftEnd = dto.shiftEnd;
    }

    await this.technicianRepository.save(tech);
    return this.findOne(technicianId);
  }

  async remove(technicianId: number) {
    const tech = await this.findOne(technicianId);
    await this.technicianRepository.remove(tech);
  }
}
