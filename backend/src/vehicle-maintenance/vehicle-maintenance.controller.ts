import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../common/enums/autopulse.enums';
import { CreateMaintenanceReminderDto } from './dto/create-maintenance-reminder.dto';
import {
  QueryMaintenanceRemindersDto,
  UpdateMaintenanceReminderDto,
} from './dto/update-maintenance-reminder.dto';
import { VehicleMaintenanceService } from './vehicle-maintenance.service';

@Controller()
export class VehicleMaintenanceController {
  constructor(
    private readonly maintenanceService: VehicleMaintenanceService,
  ) {}

  @Get('maintenance-reminders')
  findAll(
    @Query() query: QueryMaintenanceRemindersDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.findAll(query, currentUser);
  }

  @Get('maintenance-reminders/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.findOne(id, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('maintenance-reminders')
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateMaintenanceReminderDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.create(dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('maintenance-reminders/generate/:vehicleId')
  @HttpCode(HttpStatus.CREATED)
  generateForVehicle(
    @Param('vehicleId', ParseIntPipe) vehicleId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.generateForVehicle(
      vehicleId,
      undefined,
      currentUser,
    );
  }

  @Patch('maintenance-reminders/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMaintenanceReminderDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.update(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Delete('maintenance-reminders/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.maintenanceService.remove(id);
  }

  @Get('vehicles/:vehicleId/maintenance-history')
  getVehicleMaintenanceHistory(
    @Param('vehicleId', ParseIntPipe) vehicleId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.maintenanceService.getVehicleMaintenanceHistory(
      vehicleId,
      currentUser,
    );
  }
}
