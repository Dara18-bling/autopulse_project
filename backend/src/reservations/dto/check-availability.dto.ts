import { IsDateString, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CheckAvailabilityDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  serviceTypeId: number;

  @IsDateString({}, { message: 'scheduledStart must be a valid ISO 8601 date string.' })
  scheduledStart: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  technicianId?: number;
}
