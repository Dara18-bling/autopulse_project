import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  NotEquals,
} from 'class-validator';
import { Type } from 'class-transformer';
import { InventoryTransactionType } from '../../common/enums/autopulse.enums';

export class StockMovementDto {
  @IsEnum(InventoryTransactionType, {
    message: 'transactionType must be INCOMING, RESTOCKED, USAGE, ADJUSTMENT, or RETURN.',
  })
  transactionType: InventoryTransactionType;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @NotEquals(0, { message: 'Quantity cannot be zero.' })
  quantity: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  appointmentId?: number;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  notes?: string;
}
