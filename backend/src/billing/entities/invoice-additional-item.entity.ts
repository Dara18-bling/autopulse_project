import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { Invoice } from './invoice.entity';

@Entity('invoice_additional_items')
@Index('IDX_invoice_additional_items_invoice_item', ['invoiceId', 'itemId'])
export class InvoiceAdditionalItem {
  @PrimaryGeneratedColumn({ unsigned: true })
  invoiceAdditionalItemId: number;

  @Column({ type: 'int', unsigned: true })
  invoiceId: number;

  @Column({ type: 'int', unsigned: true })
  itemId: number;

  @Column({ type: 'varchar', length: 40 })
  skuSnapshot: string;

  @Column({ type: 'varchar', length: 120 })
  itemNameSnapshot: string;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  quantity: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitPrice: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  lineTotal: number;

  @ManyToOne(() => Invoice, (invoice) => invoice.additionalItems, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'invoiceId' })
  invoice: Invoice;

  @ManyToOne(() => InventoryItem, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'itemId' })
  inventoryItem: InventoryItem;
}
