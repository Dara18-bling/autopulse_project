import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AccountStatus, UserRole } from '../../common/enums/autopulse.enums';
import { Technician } from '../../technicians/entities/technician.entity';
import { Vehicle } from '../../vehicles/entities/vehicle.entity';
import { Appointment } from '../../reservations/entities/appointment.entity';
import { InventoryTransaction } from '../../inventory/entities/inventory-transaction.entity';
import { Payment } from '../../billing/entities/payment.entity';

@Entity('user_accounts')
export class UserAccount {
  @PrimaryGeneratedColumn({ unsigned: true })
  userId: number;

  @Column({ type: 'varchar', length: 100 })
  fullName: string;

  @Index('IDX_user_accounts_email', { unique: true })
  @Column({ type: 'varchar', length: 150, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255, select: false })
  passwordHash: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNumber: string | null;

  @Index('IDX_user_accounts_role')
  @Column({
    type: 'enum',
    enum: UserRole,
    default: UserRole.CUSTOMER,
  })
  role: UserRole;

  @Column({
    type: 'enum',
    enum: AccountStatus,
    default: AccountStatus.ACTIVE,
  })
  accountStatus: AccountStatus;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;

  @OneToOne(() => Technician, (technician) => technician.user)
  technicianProfile?: Technician;

  @OneToMany(() => Vehicle, (vehicle) => vehicle.owner)
  vehicles?: Vehicle[];

  @OneToMany(() => Appointment, (appointment) => appointment.customer)
  appointments?: Appointment[];

  @OneToMany(() => InventoryTransaction, (tx) => tx.responsibleUser)
  inventoryTransactions?: InventoryTransaction[];

  @OneToMany(() => Payment, (payment) => payment.recordedBy)
  recordedPayments?: Payment[];
}
