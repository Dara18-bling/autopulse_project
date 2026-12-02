import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Min } from 'class-validator';

export class DaySlotsDto {
  @IsDateString({}, { message: 'date must be a valid calendar date.' })
  date: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  serviceTypeId: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  vehicleId?: number;
}
