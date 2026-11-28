import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ServiceProgress } from '../../common/enums/autopulse.enums';

export class StartVehicleServiceDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId: number;

  @IsOptional()
  @IsEnum(ServiceProgress)
  serviceProgress?: ServiceProgress;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  odometerReading?: number;

  @IsOptional()
  @IsString()
  inspectionNotes?: string;
}

export class UpdateVehicleServiceDto {
  @IsOptional()
  @IsEnum(ServiceProgress, {
    message:
      'serviceProgress must be VEHICLE_RECEIVED, UNDER_INSPECTION, IN_PROGRESS, COMPLETED, or RELEASED.',
  })
  serviceProgress?: ServiceProgress;

  @IsOptional()
  @IsString()
  inspectionNotes?: string;

  @IsOptional()
  @IsString()
  diagnosis?: string;

  @IsOptional()
  @IsString()
  repairNotes?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  odometerReading?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  laborHours?: number;
}
