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
import { TechnicianAvailability } from '../../common/enums/autopulse.enums';
import { UserAccount } from '../../users/entities/user-account.entity';
import { Appointment } from '../../reservations/entities/appointment.entity';

@Entity('technicians')
export class Technician {
  @PrimaryGeneratedColumn({ unsigned: true })
  technicianId: number;

  @Index('IDX_technicians_user_id', { unique: true })
  @Column({ type: 'int', unsigned: true, unique: true })
  userId: number;

  @Column({ type: 'varchar', length: 100 })
  specialization: string;

  @Index('IDX_technicians_availability')
  @Column({
    type: 'enum',
    enum: TechnicianAvailability,
    default: TechnicianAvailability.AVAILABLE,
  })
  availabilityStatus: TechnicianAvailability;

  @Column({ type: 'date', nullable: true })
  hireDate: string | null;

  @Column({ type: 'time', nullable: true })
  shiftStart: string | null;

  @Column({ type: 'time', nullable: true })
  shiftEnd: string | null;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @OneToOne(() => UserAccount, (user) => user.technicianProfile, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'userId' })
  user: UserAccount;

  @OneToMany(() => Appointment, (appointment) => appointment.technician)
  appointments?: Appointment[];
}
