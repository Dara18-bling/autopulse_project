import { IsDateString } from 'class-validator';

export class ScheduleRangeDto {
  @IsDateString({}, { message: 'from must be a valid ISO 8601 date.' })
  from: string;

  @IsDateString({}, { message: 'to must be a valid ISO 8601 date.' })
  to: string;
}
