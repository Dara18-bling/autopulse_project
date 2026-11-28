import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { TechnicianAvailability } from '../../common/enums/autopulse.enums';

export class CreateTechnicianDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  specialization: string;

  @IsOptional()
  @IsEnum(TechnicianAvailability)
  availabilityStatus?: TechnicianAvailability;

  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/, {
    message: 'shiftStart must be in HH:MM or HH:MM:SS format.',
  })
  shiftStart?: string;

  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/, {
    message: 'shiftEnd must be in HH:MM or HH:MM:SS format.',
  })
  shiftEnd?: string;
}
