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
  ) {}

  async create(dto: CreateVehicleDto, currentUser: AuthenticatedUser) {
    const ownerUserId =
      currentUser.role === UserRole.WORKSHOP_MANAGER && dto.ownerUserId
        ? dto.ownerUserId
        : currentUser.userId;

    const owner = await this.userRepository.findOne({
      where: { userId: ownerUserId },
    });
    if (!owner) {
      throw new NotFoundException(`Owner user #${ownerUserId} not found.`);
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

    const saved = await this.vehicleRepository.save(vehicle);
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
        '(vehicle.plateNumber LIKE :term OR vehicle.make LIKE :term OR vehicle.model LIKE :term)',
        { term },
      );
    }

    qb.orderBy('vehicle.vehicleId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data,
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

    return vehicle;
  }

  async update(
    vehicleId: number,
    dto: UpdateVehicleDto,
    currentUser: AuthenticatedUser,
  ) {
    const vehicle = await this.findOne(vehicleId, currentUser);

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

    if (
      dto.currentMileage !== undefined &&
      dto.currentMileage < vehicle.currentMileage &&
      currentUser.role === UserRole.CUSTOMER
    ) {
      throw new BadRequestException(
        `Current mileage cannot be decreased below ${vehicle.currentMileage} km without workshop authorization.`,
      );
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
      vehicle.ownerUserId = dto.ownerUserId;
    }

    if (dto.make !== undefined) vehicle.make = dto.make.trim();
    if (dto.model !== undefined) vehicle.model = dto.model.trim();
    if (dto.year !== undefined) vehicle.year = dto.year;
    if (dto.currentMileage !== undefined) {
      vehicle.currentMileage = dto.currentMileage;
    }

    await this.vehicleRepository.save(vehicle);
    return this.findOne(vehicleId, currentUser);
  }

  async remove(vehicleId: number, currentUser: AuthenticatedUser) {
    const vehicle = await this.findOne(vehicleId, currentUser);
    if (
      currentUser.role !== UserRole.WORKSHOP_MANAGER &&
      vehicle.ownerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException('You can only delete your own vehicles.');
    }
    await this.vehicleRepository.remove(vehicle);
  }
}
