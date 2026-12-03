import {
  IsEnum,
  IsArray,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsIn,
  IsString,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { PaymentMethod, PaymentStatus } from '../../common/enums/autopulse.enums';

export class CreateInvoiceDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'laborCost cannot be negative.' })
  laborCost?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalInvoiceItemDto)
  additionalItems?: AdditionalInvoiceItemDto[];
}

export class AdditionalInvoiceItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemId: number;

  @Type(() => Number)
  @IsInt({ message: 'Purchased item quantity must be a whole number.' })
  @Min(1, { message: 'Purchased item quantity must be at least one.' })
  quantity: number;
}

export class UpdateInvoiceDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'laborCost cannot be negative.' })
  laborCost?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdditionalInvoiceItemDto)
  additionalItems?: AdditionalInvoiceItemDto[];

  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;
}

export class RecordPaymentDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'Payment amount must be greater than zero.' })
  amount: number;

  @IsEnum(PaymentMethod, {
    message: 'paymentMethod must be CASH, CARD, BANK_TRANSFER, EWALLET, or OTHER.',
  })
  paymentMethod: PaymentMethod;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  referenceNumber?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class QueryInvoicesDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId?: number;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  vehicle?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @IsOptional()
  @IsIn(['RECENT'])
  sort?: 'RECENT';
}

export class QueryPaymentsDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PaymentStatus)
  paymentStatus?: PaymentStatus;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  vehicle?: string;

  @IsOptional()
  @IsDateString()
  dateFrom?: string;

  @IsOptional()
  @IsDateString()
  dateTo?: string;

  @IsOptional()
  @IsIn(['RECENT'])
  sort?: 'RECENT';
}
