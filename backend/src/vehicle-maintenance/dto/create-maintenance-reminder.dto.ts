import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ReminderStatus, ReminderType } from '../../common/enums/autopulse.enums';

export class CreateMaintenanceReminderDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vehicleId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  serviceTypeId: number;

  @IsEnum(ReminderType, {
    message: 'reminderType must be DATE, MILEAGE, or DATE_AND_MILEAGE.',
  })
  reminderType: ReminderType;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dueMileage?: number;

  @IsOptional()
  @IsEnum(ReminderStatus)
  status?: ReminderStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}
