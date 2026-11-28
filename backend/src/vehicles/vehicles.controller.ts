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
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { QueryVehiclesDto } from './dto/query-vehicles.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { VehiclesService } from './vehicles.service';

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  findAll(
    @Query() query: QueryVehiclesDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehiclesService.findAll(query, currentUser);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehiclesService.findOne(id, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateVehicleDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehiclesService.create(dto, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateVehicleDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehiclesService.update(id, dto, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.vehiclesService.remove(id, currentUser);
  }
}
