import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PaymentMethod, PaymentStatus } from '../../common/enums/autopulse.enums';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Appointment } from '../../reservations/entities/appointment.entity';
import { Payment } from './payment.entity';
import { InvoiceAdditionalItem } from './invoice-additional-item.entity';

@Entity('invoices')
export class Invoice {
  @PrimaryGeneratedColumn({ unsigned: true })
  invoiceId: number;

  @Index('IDX_invoices_appointment_id', { unique: true })
  @Column({ type: 'int', unsigned: true, unique: true })
  appointmentId: number;

  @Column({ type: 'datetime' })
  invoiceDate: Date;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  laborCost: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  itemsCost: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  additionalItemsCost: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  totalAmount: number;

  @Index('IDX_invoices_payment_status')
  @Column({
    type: 'enum',
    enum: PaymentStatus,
    default: PaymentStatus.UNPAID,
  })
  paymentStatus: PaymentStatus;

  @Column({
    type: 'enum',
    enum: PaymentMethod,
    nullable: true,
  })
  paymentMethod: PaymentMethod | null;

  @Column({ type: 'datetime', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @OneToOne(() => Appointment, (appointment) => appointment.invoice, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'appointmentId' })
  appointment: Appointment;

  // A partial/stale inverse collection must never detach payment rows by
  // nulling their non-nullable invoiceId. Payment lifecycle is managed via
  // Payment rows, not by synchronizing this collection during Invoice saves.
  @OneToMany(() => Payment, (payment) => payment.invoice, {
    orphanedRowAction: 'disable',
  })
  payments?: Payment[];

  @OneToMany(() => InvoiceAdditionalItem, (item) => item.invoice)
  additionalItems?: InvoiceAdditionalItem[];
}
