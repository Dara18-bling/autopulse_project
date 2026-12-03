import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateInventoryItemDto {
  @IsString()
  @IsNotEmpty({ message: 'SKU is required.' })
  @MaxLength(40)
  sku: string;

  @IsString()
  @IsNotEmpty({ message: 'Item name is required.' })
  @MaxLength(120)
  itemName: string;

  @IsString()
  @IsNotEmpty({ message: 'Category is required.' })
  @MaxLength(50)
  category: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Quantity in stock must be a whole number.' })
  @Min(0, { message: 'Quantity in stock cannot be negative.' })
  quantityInStock?: number;

  @IsString()
  @IsNotEmpty({ message: 'Unit of measure is required.' })
  @MaxLength(20)
  unitOfMeasure: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Reorder level must be a whole number.' })
  @Min(0, { message: 'Reorder level cannot be negative.' })
  reorderLevel?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Hard limit cannot be negative.' })
  hardLimit?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0, { message: 'Unit cost cannot be negative.' })
  unitCost: number;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  supplierName?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
