import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReminderStatus, ReminderType } from '../../common/enums/autopulse.enums';
import { Vehicle } from '../../vehicles/entities/vehicle.entity';
import { ServiceType } from '../../service-types/entities/service-type.entity';

@Entity('maintenance_reminders')
export class MaintenanceReminder {
  @PrimaryGeneratedColumn({ unsigned: true })
  reminderId: number;

  @Index('IDX_reminders_vehicle_id')
  @Column({ type: 'int', unsigned: true })
  vehicleId: number;

  @Index('IDX_reminders_service_type_id')
  @Column({ type: 'int', unsigned: true })
  serviceTypeId: number;

  @Column({
    type: 'enum',
    enum: ReminderType,
  })
  reminderType: ReminderType;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'int', unsigned: true, nullable: true })
  dueMileage: number | null;

  @Index('IDX_reminders_status')
  @Column({
    type: 'enum',
    enum: ReminderStatus,
    default: ReminderStatus.PENDING,
  })
  status: ReminderStatus;

  @Column({ type: 'datetime', nullable: true })
  notificationSentAt: Date | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @ManyToOne(() => Vehicle, (vehicle) => vehicle.maintenanceReminders, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'vehicleId' })
  vehicle: Vehicle;

  @ManyToOne(() => ServiceType, (serviceType) => serviceType.maintenanceReminders, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'serviceTypeId' })
  serviceType: ServiceType;
}
