import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PaymentMethod } from '../../common/enums/autopulse.enums';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Invoice } from './invoice.entity';
import { UserAccount } from '../../users/entities/user-account.entity';

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn({ unsigned: true })
  paymentId: number;

  @Index('IDX_payments_invoice_id')
  @Column({ type: 'int', unsigned: true })
  invoiceId: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  amount: number;

  @Column({
    type: 'enum',
    enum: PaymentMethod,
  })
  paymentMethod: PaymentMethod;

  @Index('IDX_payments_date')
  @Column({ type: 'datetime' })
  paymentDate: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  referenceNumber: string | null;

  @Column({ type: 'int', unsigned: true })
  recordedByUserId: number;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @ManyToOne(() => Invoice, (invoice) => invoice.payments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'invoiceId' })
  invoice: Invoice;

  @ManyToOne(() => UserAccount, (user) => user.recordedPayments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'recordedByUserId' })
  recordedBy: UserAccount;
}
