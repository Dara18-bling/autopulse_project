import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Appointment } from '../reservations/entities/appointment.entity';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { MaintenanceReminder } from './entities/maintenance-reminder.entity';
import { VehicleMaintenanceController } from './vehicle-maintenance.controller';
import { VehicleMaintenanceService } from './vehicle-maintenance.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MaintenanceReminder,
      Vehicle,
      ServiceType,
      Appointment,
    ]),
  ],
  controllers: [VehicleMaintenanceController],
  providers: [VehicleMaintenanceService],
  exports: [VehicleMaintenanceService, TypeOrmModule],
})
export class VehicleMaintenanceModule {}
