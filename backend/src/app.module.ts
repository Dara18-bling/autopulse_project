import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { BillingModule } from './billing/billing.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { DashboardModule } from './dashboard/dashboard.module';
import { allEntities } from './database/data-source';
import { InventoryModule } from './inventory/inventory.module';
import { ReservationsModule } from './reservations/reservations.module';
import { ServiceTypesModule } from './service-types/service-types.module';
import { TechniciansModule } from './technicians/technicians.module';
import { UsersModule } from './users/users.module';
import { VehicleMaintenanceModule } from './vehicle-maintenance/vehicle-maintenance.module';
import { VehicleServicesModule } from './vehicle-services/vehicle-services.module';
import { VehiclesModule } from './vehicles/vehicles.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env'],
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const required = ['DB_HOST', 'DB_PORT', 'DB_USERNAME', 'DB_DATABASE', 'JWT_SECRET'];
        const missing = required.filter((key) => !configService.get<string>(key));
        if (missing.length > 0) {
          throw new Error(
            `Missing required environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and configure them.`,
          );
        }

        return {
          type: 'mysql',
          host: configService.get<string>('DB_HOST'),
          port: Number(configService.get<string>('DB_PORT')),
          username: configService.get<string>('DB_USERNAME'),
          password: configService.get<string>('DB_PASSWORD') ?? '',
          database: configService.get<string>('DB_DATABASE'),
          entities: allEntities,
          synchronize: false,
          migrationsRun: false,
          timezone: 'Z',
        };
      },
    }),
    AuthModule,
    UsersModule,
    TechniciansModule,
    VehiclesModule,
    ServiceTypesModule,
    ReservationsModule,
    VehicleServicesModule,
    InventoryModule,
    VehicleMaintenanceModule,
    BillingModule,
    DashboardModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
