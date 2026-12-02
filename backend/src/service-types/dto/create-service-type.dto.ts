import {
  IsBoolean,
  IsInt,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { BUILT_IN_SERVICE_IMAGE_IDS } from '../service-image-storage';

export class CreateServiceTypeDto {
  @IsString()
  @IsNotEmpty({ message: 'Service name is required.' })
  @MaxLength(100)
  serviceName: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Estimated duration must be at least 1 minute.' })
  @Max(4294967295)
  estimatedDuration: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Base price cannot be negative.' })
  @Max(99999999.99)
  basePrice: number;

  @IsOptional()
  @Transform(({ value }) => value === '' ? null : value === undefined ? undefined : Number(value))
  @IsInt()
  @Min(1)
  @Max(4294967295)
  recommendedIntervalKm?: number;

  @IsOptional()
  @Transform(({ value }) => value === '' ? null : value === undefined ? undefined : Number(value))
  @IsInt()
  @Min(1)
  @Max(65535)
  recommendedIntervalMonths?: number;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value, obj, key }) => {
    const rawValue = obj?.[key];
    if (rawValue === 'true') return true;
    if (rawValue === 'false') return false;
    return value;
  })
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @IsIn(['built_in', 'custom'])
  imageType?: 'built_in' | 'custom';

  @IsOptional()
  @IsString()
  @IsIn(BUILT_IN_SERVICE_IMAGE_IDS)
  imagePath?: string;
}
