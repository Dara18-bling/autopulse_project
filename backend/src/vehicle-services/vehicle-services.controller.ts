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
import {
  AddAppointmentItemDto,
  CreateAppointmentItemBodyDto,
  QueryVehicleServicesDto,
  UpdateAppointmentItemDto,
} from './dto/appointment-item.dto';
import {
  StartVehicleServiceDto,
  UpdateVehicleServiceDto,
} from './dto/vehicle-service.dto';
import { VehicleServicesService } from './vehicle-services.service';

@Controller()
export class VehicleServicesController {
  constructor(
    private readonly vehicleServicesService: VehicleServicesService,
  ) {}

  @Get('vehicle-services')
  findAll(
    @Query() query: QueryVehicleServicesDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.findAll(query, currentUser);
  }

  @Get('vehicle-services/:id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.findOne(id, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('vehicle-services')
  @HttpCode(HttpStatus.CREATED)
  startService(
    @Body() dto: StartVehicleServiceDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.startService(dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Patch('vehicle-services/:id')
  updateService(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVehicleServiceDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.updateService(id, dto, currentUser);
  }

  @Get('vehicle-services/:id/items')
  getServiceItems(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.getAppointmentItems(id, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('vehicle-services/:id/items')
  @HttpCode(HttpStatus.CREATED)
  addServiceItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddAppointmentItemDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.addAppointmentItem(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Patch('vehicle-services/:id/items/:itemId')
  updateServiceItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateAppointmentItemDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.updateAppointmentItem(
      id,
      itemId,
      dto,
      currentUser,
    );
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Delete('vehicle-services/:id/items/:itemId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeServiceItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.removeAppointmentItem(
      id,
      itemId,
      currentUser,
    );
  }

  @Get('appointment-items')
  getAppointmentItemsByQuery(
    @Query('appointmentId', ParseIntPipe) appointmentId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.getAppointmentItems(
      appointmentId,
      currentUser,
    );
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('appointment-items')
  @HttpCode(HttpStatus.CREATED)
  createAppointmentItem(
    @Body() dto: CreateAppointmentItemBodyDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehicleServicesService.addAppointmentItem(
      dto.appointmentId,
      dto,
      currentUser,
    );
  }
}
