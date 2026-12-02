import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { Appointment } from '../reservations/entities/appointment.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { QueryVehiclesDto } from './dto/query-vehicles.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { Vehicle } from './entities/vehicle.entity';

@Injectable()
export class VehiclesService {
  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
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

  private async saveVehicle(vehicle: Vehicle): Promise<Vehicle> {
    try {
      return await this.vehicleRepository.save(vehicle);
    } catch (error) {
      const databaseError = error as {
        code?: string;
        driverError?: { code?: string };
      };
      if (
        databaseError.code === 'ER_DUP_ENTRY' ||
        databaseError.driverError?.code === 'ER_DUP_ENTRY'
      ) {
        throw new ConflictException(
          'That plate number or chassis/VIN number is already registered.',
        );
      }
      throw error;
    }
  }

  async create(dto: CreateVehicleDto, currentUser: AuthenticatedUser) {
    if (
      currentUser.role === UserRole.WORKSHOP_MANAGER &&
      dto.ownerUserId === undefined
    ) {
      throw new BadRequestException(
        'A customer account must be selected as the vehicle owner.',
      );
    }

    const ownerUserId =
      currentUser.role === UserRole.WORKSHOP_MANAGER
        ? dto.ownerUserId!
        : currentUser.userId;

    const owner = await this.userRepository.findOne({
      where: { userId: ownerUserId },
    });
    if (!owner) {
      throw new NotFoundException(`Owner user #${ownerUserId} not found.`);
    }
    if (owner.role !== UserRole.CUSTOMER) {
      throw new BadRequestException('Vehicle owner must be a customer account.');
    }

    const plateNumber = dto.plateNumber.trim().toUpperCase();
    const existingPlate = await this.vehicleRepository.findOne({
      where: { plateNumber },
    });
    if (existingPlate) {
      throw new ConflictException(`Plate number ${plateNumber} is already registered.`);
    }

    const chassisNumber = dto.chassisNumber?.trim().toUpperCase() || null;
    if (chassisNumber) {
      const existingChassis = await this.vehicleRepository.findOne({
        where: { chassisNumber },
      });
      if (existingChassis) {
        throw new ConflictException(
          `Chassis/VIN number ${chassisNumber} is already registered.`,
        );
      }
    }

    const vehicle = this.vehicleRepository.create({
      ownerUserId,
      plateNumber,
      make: dto.make.trim(),
      model: dto.model.trim(),
      year: dto.year,
      chassisNumber,
      currentMileage: dto.currentMileage ?? 0,
    });

    const saved = await this.saveVehicle(vehicle);
    return this.findOne(saved.vehicleId, currentUser);
  }

  async findAll(query: QueryVehiclesDto, currentUser: AuthenticatedUser) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.vehicleRepository
      .createQueryBuilder('vehicle')
      .leftJoinAndSelect('vehicle.owner', 'owner');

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
    } else if (query.ownerUserId) {
      qb.andWhere('vehicle.ownerUserId = :ownerUserId', {
        ownerUserId: query.ownerUserId,
      });
    }

    if (query.plateNumber?.trim()) {
      qb.andWhere('vehicle.plateNumber LIKE :plate', {
        plate: `%${query.plateNumber.trim().toUpperCase()}%`,
      });
    }

    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere(
        '(CAST(vehicle.vehicleId AS CHAR) LIKE :term OR vehicle.plateNumber LIKE :term OR vehicle.make LIKE :term OR vehicle.model LIKE :term OR CAST(vehicle.year AS CHAR) LIKE :term OR CAST(vehicle.currentMileage AS CHAR) LIKE :term OR owner.fullName LIKE :term)',
        { term },
      );
    }

    qb.orderBy('vehicle.vehicleId', currentUser.role === UserRole.WORKSHOP_MANAGER ? 'ASC' : 'DESC')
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

  async findOne(vehicleId: number, currentUser: AuthenticatedUser) {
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
      throw new ForbiddenException('You can only access your own vehicles.');
    }

    if (currentUser.role === UserRole.TECHNICIAN) {
      const assignedVehicleIds = await this.getAssignedVehicleIds(
        currentUser.technicianId,
      );
      if (!assignedVehicleIds.includes(vehicle.vehicleId)) {
        throw new ForbiddenException(
          'You can only access vehicles assigned to you.',
        );
      }
    }

    return protectUserContacts(vehicle, currentUser);
  }

  async update(
    vehicleId: number,
    dto: UpdateVehicleDto,
    currentUser: AuthenticatedUser,
  ) {
    const vehicle = await this.findOne(vehicleId, currentUser);

    if (currentUser.role === UserRole.TECHNICIAN) {
      throw new ForbiddenException('Technicians cannot modify vehicle records.');
    }

    if (
      currentUser.role === UserRole.CUSTOMER &&
      vehicle.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException('You can only update your own vehicles.');
    }

    if (
      currentUser.role === UserRole.CUSTOMER &&
      dto.ownerUserId !== undefined &&
      dto.ownerUserId !== vehicle.ownerUserId
    ) {
      throw new ForbiddenException('Customers cannot transfer vehicle ownership.');
    }

    if (dto.currentMileage !== undefined) {
      const highestRecorded = await this.appointmentRepository
        .createQueryBuilder('appointment')
        .select('MAX(appointment.odometerReading)', 'maxOdometer')
        .where('appointment.vehicleId = :vehicleId', { vehicleId })
        .andWhere('appointment.odometerReading IS NOT NULL')
        .getRawOne<{ maxOdometer: string | null }>();
      const recordedMileage = Number(highestRecorded?.maxOdometer ?? 0);

      if (
        currentUser.role === UserRole.WORKSHOP_MANAGER &&
        dto.currentMileage < recordedMileage
      ) {
        throw new BadRequestException(
          `Current mileage cannot be decreased below the highest recorded odometer reading (${recordedMileage} km).`,
        );
      }
      if (
        currentUser.role === UserRole.CUSTOMER &&
        dto.currentMileage < Math.max(vehicle.currentMileage, recordedMileage)
      ) {
        throw new BadRequestException(
          `Current mileage cannot be decreased below ${Math.max(vehicle.currentMileage, recordedMileage)} km without workshop authorization.`,
        );
      }
    }

    if (dto.plateNumber !== undefined) {
      const nextPlate = dto.plateNumber.trim().toUpperCase();
      if (nextPlate !== vehicle.plateNumber) {
        const existing = await this.vehicleRepository.findOne({
          where: { plateNumber: nextPlate },
        });
        if (existing) {
          throw new ConflictException(`Plate number ${nextPlate} already exists.`);
        }
        vehicle.plateNumber = nextPlate;
      }
    }

    if (dto.chassisNumber !== undefined) {
      const nextChassis = dto.chassisNumber?.trim().toUpperCase() || null;
      if (nextChassis && nextChassis !== vehicle.chassisNumber) {
        const existing = await this.vehicleRepository.findOne({
          where: { chassisNumber: nextChassis },
        });
        if (existing) {
          throw new ConflictException(
            `Chassis/VIN number ${nextChassis} already exists.`,
          );
        }
      }
      vehicle.chassisNumber = nextChassis;
    }

    if (
      currentUser.role === UserRole.WORKSHOP_MANAGER &&
      dto.ownerUserId !== undefined
    ) {
      const owner = await this.userRepository.findOne({
        where: { userId: dto.ownerUserId },
      });
      if (!owner) {
        throw new NotFoundException(`Owner user #${dto.ownerUserId} not found.`);
      }
      if (owner.role !== UserRole.CUSTOMER) {
        throw new BadRequestException(
          'Vehicle owner must be a customer account.',
        );
      }
      vehicle.ownerUserId = dto.ownerUserId;
    }

    if (dto.make !== undefined) vehicle.make = dto.make.trim();
    if (dto.model !== undefined) vehicle.model = dto.model.trim();
    if (dto.year !== undefined) vehicle.year = dto.year;
    if (dto.currentMileage !== undefined) {
      vehicle.currentMileage = dto.currentMileage;
    }

    await this.saveVehicle(vehicle);
    return this.findOne(vehicleId, currentUser);
  }

  async remove(vehicleId: number, currentUser: AuthenticatedUser) {
    const vehicle = await this.findOne(vehicleId, currentUser);
    if (currentUser.role === UserRole.TECHNICIAN) {
      throw new ForbiddenException('Technicians cannot delete vehicles.');
    }
    if (
      currentUser.role !== UserRole.WORKSHOP_MANAGER &&
      vehicle.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException('You can only delete your own vehicles.');
    }
    await this.vehicleRepository.remove(vehicle);
  }
}
