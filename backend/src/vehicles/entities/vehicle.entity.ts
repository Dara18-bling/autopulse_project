import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { UserAccount } from '../../users/entities/user-account.entity';
import { Appointment } from '../../reservations/entities/appointment.entity';
import { MaintenanceReminder } from '../../vehicle-maintenance/entities/maintenance-reminder.entity';

@Entity('vehicles')
export class Vehicle {
  @PrimaryGeneratedColumn({ unsigned: true })
  vehicleId: number;

  @Index('IDX_vehicles_owner_user_id')
  @Column({ type: 'int', unsigned: true })
  ownerUserId: number;

  @Index('IDX_vehicles_plate_number', { unique: true })
  @Column({ type: 'varchar', length: 15, unique: true })
  plateNumber: string;

  @Column({ type: 'varchar', length: 60 })
  make: string;

  @Column({ type: 'varchar', length: 60 })
  model: string;

  @Column({ type: 'smallint', unsigned: true })
  year: number;

  @Index('IDX_vehicles_chassis_number', { unique: true })
  @Column({ type: 'varchar', length: 50, nullable: true, unique: true })
  chassisNumber: string | null;

  @Column({ type: 'int', unsigned: true, default: 0 })
  currentMileage: number;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @ManyToOne(() => UserAccount, (user) => user.vehicles, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'ownerUserId' })
  owner: UserAccount;

  @OneToMany(() => Appointment, (appointment) => appointment.vehicle)
  appointments?: Appointment[];

  @OneToMany(() => MaintenanceReminder, (reminder) => reminder.vehicle)
  maintenanceReminders?: MaintenanceReminder[];
}
