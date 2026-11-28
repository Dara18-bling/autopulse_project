import { IsEnum, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { TechnicianAvailability } from '../../common/enums/autopulse.enums';

export class QueryTechniciansDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(TechnicianAvailability)
  availabilityStatus?: TechnicianAvailability;

  @IsOptional()
  @IsString()
  specialization?: string;
}
