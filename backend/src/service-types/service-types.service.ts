import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateServiceTypeDto } from './dto/create-service-type.dto';
import { QueryServiceTypesDto } from './dto/query-service-types.dto';
import { UpdateServiceTypeDto } from './dto/update-service-type.dto';
import { ServiceType } from './entities/service-type.entity';

@Injectable()
export class ServiceTypesService {
  constructor(
    @InjectRepository(ServiceType)
    private readonly serviceTypeRepository: Repository<ServiceType>,
  ) {}

  async create(dto: CreateServiceTypeDto) {
    const serviceName = dto.serviceName.trim();
    const existing = await this.serviceTypeRepository.findOne({
      where: { serviceName },
    });
    if (existing) {
      throw new ConflictException(`Service type "${serviceName}" already exists.`);
    }

    const entity = this.serviceTypeRepository.create({
      serviceName,
      description: dto.description?.trim() || null,
      estimatedDuration: dto.estimatedDuration,
      basePrice: Number(dto.basePrice),
      recommendedIntervalKm: dto.recommendedIntervalKm ?? null,
      recommendedIntervalMonths: dto.recommendedIntervalMonths ?? null,
      isActive: dto.isActive ?? true,
    });

    return this.serviceTypeRepository.save(entity);
  }

  async findAll(query: QueryServiceTypesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.serviceTypeRepository.createQueryBuilder('service');
    if (!query.includeInactive) {
      qb.andWhere('service.isActive = :isActive', { isActive: true });
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere(
        '(service.serviceName LIKE :term OR service.description LIKE :term)',
        { term },
      );
    }

    qb.orderBy('service.serviceTypeId', 'ASC')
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

  async findOne(serviceTypeId: number) {
    const serviceType = await this.serviceTypeRepository.findOne({
      where: { serviceTypeId },
    });
    if (!serviceType) {
      throw new NotFoundException(`Service type #${serviceTypeId} not found.`);
    }
    return serviceType;
  }

  async update(serviceTypeId: number, dto: UpdateServiceTypeDto) {
    const serviceType = await this.findOne(serviceTypeId);

    if (dto.serviceName !== undefined) {
      const nextName = dto.serviceName.trim();
      if (nextName !== serviceType.serviceName) {
        const existing = await this.serviceTypeRepository.findOne({
          where: { serviceName: nextName },
        });
        if (existing) {
          throw new ConflictException(`Service type "${nextName}" already exists.`);
        }
        serviceType.serviceName = nextName;
      }
    }

    if (dto.description !== undefined) {
      serviceType.description = dto.description?.trim() || null;
    }
    if (dto.estimatedDuration !== undefined) {
      serviceType.estimatedDuration = dto.estimatedDuration;
    }
    if (dto.basePrice !== undefined) {
      serviceType.basePrice = Number(dto.basePrice);
    }
    if (dto.recommendedIntervalKm !== undefined) {
      serviceType.recommendedIntervalKm = dto.recommendedIntervalKm;
    }
    if (dto.recommendedIntervalMonths !== undefined) {
      serviceType.recommendedIntervalMonths = dto.recommendedIntervalMonths;
    }
    if (dto.isActive !== undefined) {
      serviceType.isActive = dto.isActive;
    }

    return this.serviceTypeRepository.save(serviceType);
  }

  async remove(serviceTypeId: number) {
    const serviceType = await this.findOne(serviceTypeId);
    await this.serviceTypeRepository.remove(serviceType);
  }
}
