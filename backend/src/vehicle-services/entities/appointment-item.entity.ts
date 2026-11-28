import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { Appointment } from '../../reservations/entities/appointment.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';

@Entity('appointment_items')
export class AppointmentItem {
  @PrimaryColumn({ type: 'int', unsigned: true })
  appointmentId: number;

  @PrimaryColumn({ type: 'int', unsigned: true })
  itemId: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  quantityUsed: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  unitCostAtUse: number;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @ManyToOne(() => Appointment, (appointment) => appointment.appointmentItems, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'appointmentId' })
  appointment: Appointment;

  @ManyToOne(() => InventoryItem, (item) => item.appointmentItems, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'itemId' })
  inventoryItem: InventoryItem;
}
