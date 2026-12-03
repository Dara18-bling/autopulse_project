import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { AppointmentItem } from '../../vehicle-services/entities/appointment-item.entity';
import { InventoryTransaction } from './inventory-transaction.entity';

@Entity('inventory_items')
export class InventoryItem {
  @PrimaryGeneratedColumn({ unsigned: true })
  itemId: number;

  @Index('IDX_inventory_items_sku', { unique: true })
  @Column({ type: 'varchar', length: 40, unique: true })
  sku: string;

  @Column({ type: 'varchar', length: 120 })
  itemName: string;

  @Index('IDX_inventory_items_category')
  @Column({ type: 'varchar', length: 50 })
  category: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  quantityInStock: number;

  @Column({ type: 'varchar', length: 20 })
  unitOfMeasure: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  reorderLevel: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  hardLimit: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  unitCost: number;

  @Column({ type: 'varchar', length: 150, nullable: true })
  supplierName: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  lastUpdated: Date;

  @OneToMany(() => AppointmentItem, (appItem) => appItem.inventoryItem)
  appointmentItems?: AppointmentItem[];

  @OneToMany(() => InventoryTransaction, (tx) => tx.inventoryItem)
  transactions?: InventoryTransaction[];
}
