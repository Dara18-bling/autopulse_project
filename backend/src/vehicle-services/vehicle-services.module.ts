import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { VehicleMaintenanceModule } from '../vehicle-maintenance/vehicle-maintenance.module';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { AppointmentItem } from './entities/appointment-item.entity';
import { VehicleServicesController } from './vehicle-services.controller';
import { VehicleServicesService } from './vehicle-services.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Appointment,
      AppointmentItem,
      InventoryItem,
      InventoryTransaction,
      Vehicle,
    ]),
    VehicleMaintenanceModule,
  ],
  controllers: [VehicleServicesController],
  providers: [VehicleServicesService],
  exports: [VehicleServicesService, TypeOrmModule],
})
export class VehicleServicesModule {}
