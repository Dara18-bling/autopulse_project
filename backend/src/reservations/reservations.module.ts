import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { Appointment } from './entities/appointment.entity';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Appointment, Vehicle, ServiceType, Technician]),
  ],
  controllers: [ReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService, TypeOrmModule],
})
export class ReservationsModule {}
