import 'reflect-metadata';
import * as dotenv from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';
import { UserAccount } from '../users/entities/user-account.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Appointment } from '../reservations/entities/appointment.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Invoice } from '../billing/entities/invoice.entity';
import { Payment } from '../billing/entities/payment.entity';
import { InvoiceAdditionalItem } from '../billing/entities/invoice-additional-item.entity';
import { MaintenanceReminder } from '../vehicle-maintenance/entities/maintenance-reminder.entity';

dotenv.config();

export const allEntities = [
  UserAccount,
  Technician,
  Vehicle,
  ServiceType,
  Appointment,
  InventoryItem,
  AppointmentItem,
  InventoryTransaction,
  Invoice,
  Payment,
  InvoiceAdditionalItem,
  MaintenanceReminder,
];

export const dataSourceOptions: DataSourceOptions = {
  type: 'mysql',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 3306),
  username: process.env.DB_USERNAME || 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_DATABASE || 'autopulse_db',
  entities: allEntities,
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  synchronize: false,
  logging: false,
  timezone: 'Z',
};

export const AppDataSource = new DataSource(dataSourceOptions);
