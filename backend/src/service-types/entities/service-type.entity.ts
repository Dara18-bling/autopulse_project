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
import { Appointment } from '../../reservations/entities/appointment.entity';
import { MaintenanceReminder } from '../../vehicle-maintenance/entities/maintenance-reminder.entity';

@Entity('service_types')
export class ServiceType {
  @PrimaryGeneratedColumn({ unsigned: true })
  serviceTypeId: number;

  @Index('IDX_service_types_name', { unique: true })
  @Column({ type: 'varchar', length: 100, unique: true })
  serviceName: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'int', unsigned: true })
  estimatedDuration: number;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  basePrice: number;

  @Column({ type: 'int', unsigned: true, nullable: true })
  recommendedIntervalKm: number | null;

  @Column({ type: 'smallint', unsigned: true, nullable: true })
  recommendedIntervalMonths: number | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  imagePath: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  imageType: 'built_in' | 'custom' | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @OneToMany(() => Appointment, (appointment) => appointment.serviceType)
  appointments?: Appointment[];

  @OneToMany(() => MaintenanceReminder, (reminder) => reminder.serviceType)
  maintenanceReminders?: MaintenanceReminder[];
}
