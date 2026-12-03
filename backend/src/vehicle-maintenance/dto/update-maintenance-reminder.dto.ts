import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ReminderStatus, ReminderType } from '../../common/enums/autopulse.enums';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class UpdateMaintenanceReminderDto {
  @IsOptional()
  @IsEnum(ReminderType)
  reminderType?: ReminderType;

  @IsOptional()
  @IsDateString()
  dueDate?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dueMileage?: number | null;

  @IsOptional()
  @IsEnum(ReminderStatus)
  status?: ReminderStatus;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class QueryMaintenanceRemindersDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vehicleId?: number;

  @IsOptional()
  @IsEnum(ReminderStatus)
  status?: ReminderStatus;

  @IsOptional()
  @IsEnum(ReminderType)
  reminderType?: ReminderType;
}
