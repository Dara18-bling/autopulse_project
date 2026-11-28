import { IsEnum, IsInt, IsNumber, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { ServiceProgress } from '../../common/enums/autopulse.enums';

export class QueryVehicleServicesDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(ServiceProgress)
  serviceProgress?: ServiceProgress;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vehicleId?: number;
}

export class AddAppointmentItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemId: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'quantityUsed must be greater than zero.' })
  quantityUsed: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitCostAtUse?: number;
}

export class CreateAppointmentItemBodyDto extends AddAppointmentItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId: number;
}

export class UpdateAppointmentItemDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'quantityUsed must be greater than zero.' })
  quantityUsed?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  unitCostAtUse?: number;
}
