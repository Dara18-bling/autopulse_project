import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateVehicleDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ownerUserId?: number;

  @IsString()
  @IsNotEmpty({ message: 'Plate number is required.' })
  @MaxLength(15)
  plateNumber: string;

  @IsString()
  @IsNotEmpty({ message: 'Make is required.' })
  @MaxLength(60)
  make: string;

  @IsString()
  @IsNotEmpty({ message: 'Model is required.' })
  @MaxLength(60)
  model: string;

  @Type(() => Number)
  @IsInt()
  @Min(1950)
  @Max(2100)
  year: number;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  chassisNumber?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  currentMileage?: number;
}
