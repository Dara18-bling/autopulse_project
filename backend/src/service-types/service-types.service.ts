import {
  BadRequestException,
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
import {
  BUILT_IN_SERVICE_IMAGE_IDS,
  removeStoredServiceImage,
  storeServiceImage,
} from './service-image-storage';

@Injectable()
export class ServiceTypesService {
  constructor(
    @InjectRepository(ServiceType)
    private readonly serviceTypeRepository: Repository<ServiceType>,
  ) {}

  private async cleanupOldImage(imagePath: string | null) {
    if (!imagePath?.startsWith('service-images/')) return;
    const stillReferenced = await this.serviceTypeRepository.count({ where: { imagePath } });
    if (stillReferenced === 0) {
      try { await removeStoredServiceImage(imagePath); } catch { /* Keep the saved record if filesystem cleanup is unavailable. */ }
    }
  }

  private validateImageSelection(dto: CreateServiceTypeDto | UpdateServiceTypeDto, file?: { buffer: Buffer; size: number; mimetype: string }) {
    if (file) {
      if (dto.imagePath || (dto.imageType && dto.imageType !== 'custom')) {
        throw new BadRequestException('Choose either a built-in service image or an uploaded image.');
      }
      return 'custom' as const;
    }
    if (dto.imageType === 'custom') {
      throw new BadRequestException('Select an image file before saving the custom image.');
    }
    if (dto.imagePath && dto.imageType !== 'built_in') {
      throw new BadRequestException('Only a built-in image identifier can be supplied without an uploaded file.');
    }
    if (dto.imageType === 'built_in' && (!dto.imagePath || !BUILT_IN_SERVICE_IMAGE_IDS.includes(dto.imagePath as (typeof BUILT_IN_SERVICE_IMAGE_IDS)[number]))) {
      throw new BadRequestException('Select a valid built-in service image.');
    }
    return dto.imageType;
  }

  async create(dto: CreateServiceTypeDto, file?: { buffer: Buffer; size: number; mimetype: string }) {
    const serviceName = dto.serviceName.trim();
    if (!serviceName) throw new BadRequestException('Service name is required.');
    const existing = await this.serviceTypeRepository.findOne({
      where: { serviceName },
    });
    if (existing) {
      throw new ConflictException(`Service type "${serviceName}" already exists.`);
    }

    const imageType = this.validateImageSelection(dto, file);
    const imagePath = file ? await storeServiceImage(file) : dto.imageType === 'built_in' ? dto.imagePath! : null;
    const entity = this.serviceTypeRepository.create({
      serviceName,
      description: dto.description?.trim() || null,
      estimatedDuration: dto.estimatedDuration,
      basePrice: Number(dto.basePrice),
      recommendedIntervalKm: dto.recommendedIntervalKm ?? null,
      recommendedIntervalMonths: dto.recommendedIntervalMonths ?? null,
      isActive: dto.isActive ?? true,
      imageType: imageType ?? null,
      imagePath,
    });

    try {
      return await this.serviceTypeRepository.save(entity);
    } catch (error) {
      if (file) await removeStoredServiceImage(imagePath);
      throw error;
    }
  }

  async findAll(query: QueryServiceTypesDto, allowInactive = false) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.serviceTypeRepository.createQueryBuilder('service');
    if (!allowInactive || !query.includeInactive) {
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

  async update(serviceTypeId: number, dto: UpdateServiceTypeDto, file?: { buffer: Buffer; size: number; mimetype: string }) {
    const serviceType = await this.findOne(serviceTypeId);
    const originalImagePath = serviceType.imagePath;
    const imageType = this.validateImageSelection(dto, file);
    const newImagePath = file ? await storeServiceImage(file) : dto.imageType === 'built_in' ? dto.imagePath : undefined;

    if (dto.serviceName !== undefined) {
      const nextName = dto.serviceName.trim();
      if (!nextName) throw new BadRequestException('Service name is required.');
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

    if (newImagePath !== undefined) {
      serviceType.imagePath = newImagePath;
      serviceType.imageType = imageType ?? null;
    }

    try {
      const updated = await this.serviceTypeRepository.save(serviceType);
      if (newImagePath !== undefined && originalImagePath !== newImagePath) {
        await this.cleanupOldImage(originalImagePath);
      }
      return updated;
    } catch (error) {
      if (file) await removeStoredServiceImage(newImagePath);
      throw error;
    }
  }

  async remove(serviceTypeId: number) {
    const serviceType = await this.findOne(serviceTypeId);
    await this.serviceTypeRepository.remove(serviceType);
    await this.cleanupOldImage(serviceType.imagePath);
  }
}
