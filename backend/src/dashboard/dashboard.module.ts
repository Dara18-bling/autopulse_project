import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invoice } from '../billing/entities/invoice.entity';
import { Payment } from '../billing/entities/payment.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { MaintenanceReminder } from '../vehicle-maintenance/entities/maintenance-reminder.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserAccount,
      Technician,
      Vehicle,
      Appointment,
      InventoryItem,
      Invoice,
      Payment,
      MaintenanceReminder,
      AppointmentItem,
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
