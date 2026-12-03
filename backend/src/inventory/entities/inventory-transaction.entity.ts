import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { InventoryTransactionType } from '../../common/enums/autopulse.enums';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { InventoryItem } from './inventory-item.entity';
import { UserAccount } from '../../users/entities/user-account.entity';
import { Appointment } from '../../reservations/entities/appointment.entity';

@Entity('inventory_transactions')
export class InventoryTransaction {
  @PrimaryGeneratedColumn({ unsigned: true })
  transactionId: number;

  @Index('IDX_inv_tx_item_id')
  @Column({ type: 'int', unsigned: true })
  itemId: number;

  @Index('IDX_inv_tx_type')
  @Column({
    type: 'enum',
    enum: InventoryTransactionType,
  })
  transactionType: InventoryTransactionType;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  quantity: number;

  @Index('IDX_inv_tx_date')
  @Column({ type: 'datetime' })
  transactionDate: Date;

  @Index('IDX_inv_tx_user_id')
  @Column({ type: 'int', unsigned: true })
  responsibleUserId: number;

  @Index('IDX_inv_tx_appointment_id')
  @Column({ type: 'int', unsigned: true, nullable: true })
  appointmentId: number | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  @Index('IDX_inventory_tx_invoice_id')
  invoiceId?: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @ManyToOne(() => InventoryItem, (item) => item.transactions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'itemId' })
  inventoryItem: InventoryItem;

  @ManyToOne(() => UserAccount, (user) => user.inventoryTransactions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'responsibleUserId' })
  responsibleUser: UserAccount;

  @ManyToOne(() => Appointment, (appointment) => appointment.inventoryTransactions, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'appointmentId' })
  appointment: Appointment | null;
}
