import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateServiceTypeDto {
  @IsString()
  @IsNotEmpty({ message: 'Service name is required.' })
  @MaxLength(100)
  serviceName: string;

  @IsOptional()
  @IsString()
  description?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'Estimated duration must be at least 1 minute.' })
  estimatedDuration: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Base price cannot be negative.' })
  basePrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recommendedIntervalKm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  recommendedIntervalMonths?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
