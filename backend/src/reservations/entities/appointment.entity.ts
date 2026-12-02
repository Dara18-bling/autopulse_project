import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  AppointmentStatus,
  ServiceProgress,
} from '../../common/enums/autopulse.enums';
import { decimalTransformer } from '../../common/transformers/decimal.transformer';
import { UserAccount } from '../../users/entities/user-account.entity';
import { Vehicle } from '../../vehicles/entities/vehicle.entity';
import { ServiceType } from '../../service-types/entities/service-type.entity';
import { Technician } from '../../technicians/entities/technician.entity';
import { AppointmentItem } from '../../vehicle-services/entities/appointment-item.entity';
import { Invoice } from '../../billing/entities/invoice.entity';
import { InventoryTransaction } from '../../inventory/entities/inventory-transaction.entity';

@Entity('appointments')
export class Appointment {
  @PrimaryGeneratedColumn({ unsigned: true })
  appointmentId: number;

  @Index('IDX_appointments_customer_id')
  @Column({ type: 'int', unsigned: true })
  customerUserId: number;

  @Index('IDX_appointments_vehicle_id')
  @Column({ type: 'int', unsigned: true })
  vehicleId: number;

  @Index('IDX_appointments_service_type_id')
  @Column({ type: 'int', unsigned: true })
  serviceTypeId: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serviceNameSnapshot: string | null;

  @Column({ type: 'text', nullable: true })
  serviceDescriptionSnapshot: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  estimatedDurationSnapshot: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  basePriceSnapshot: number | null;

  @Index('IDX_appointments_technician_id')
  @Column({ type: 'int', unsigned: true, nullable: true })
  technicianId: number | null;

  @Index('IDX_appointments_scheduled_start')
  @Column({ type: 'datetime' })
  scheduledStart: Date;

  @Column({ type: 'datetime' })
  scheduledEnd: Date;

  @Index('IDX_appointments_status')
  @Column({
    type: 'enum',
    enum: AppointmentStatus,
    default: AppointmentStatus.PENDING,
  })
  status: AppointmentStatus;

  @Index('IDX_appointments_service_progress')
  @Column({
    type: 'enum',
    enum: ServiceProgress,
    nullable: true,
  })
  serviceProgress: ServiceProgress | null;

  @Column({ type: 'text', nullable: true })
  customerNotes: string | null;

  @Column({ type: 'text', nullable: true })
  inspectionNotes: string | null;

  @Column({ type: 'datetime', nullable: true })
  dateStarted: Date | null;

  @Column({ type: 'datetime', nullable: true })
  dateCompleted: Date | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  odometerReading: number | null;

  @Column({ type: 'text', nullable: true })
  diagnosis: string | null;

  @Column({ type: 'text', nullable: true })
  repairNotes: string | null;

  @Column({
    type: 'decimal',
    precision: 6,
    scale: 2,
    nullable: true,
    transformer: decimalTransformer,
  })
  laborHours: number | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @ManyToOne(() => UserAccount, (user) => user.appointments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'customerUserId' })
  customer: UserAccount;

  @ManyToOne(() => Vehicle, (vehicle) => vehicle.appointments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'vehicleId' })
  vehicle: Vehicle;

  @ManyToOne(() => ServiceType, (serviceType) => serviceType.appointments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'serviceTypeId' })
  serviceType: ServiceType;

  @ManyToOne(() => Technician, (technician) => technician.appointments, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'technicianId' })
  technician: Technician | null;

  @OneToMany(() => AppointmentItem, (item) => item.appointment)
  appointmentItems?: AppointmentItem[];

  @OneToOne(() => Invoice, (invoice) => invoice.appointment)
  invoice?: Invoice | null;

  @OneToMany(() => InventoryTransaction, (tx) => tx.appointment)
  inventoryTransactions?: InventoryTransaction[];
}
