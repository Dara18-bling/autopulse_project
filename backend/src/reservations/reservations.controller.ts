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
import { CheckAvailabilityDto } from './dto/check-availability.dto';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { DaySlotsDto } from './dto/day-slots.dto';
import { QueryAppointmentsDto } from './dto/query-appointments.dto';
import { ScheduleRangeDto } from './dto/schedule-range.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { ReservationsService } from './reservations.service';

@Controller('appointments')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get('availability')
  checkAvailability(@Query() query: CheckAvailabilityDto) {
    return this.reservationsService.checkAvailability(query);
  }

  @Get('schedule')
  getSchedule(@Query() query: ScheduleRangeDto) {
    return this.reservationsService.getSchedule(query);
  }

  @Get('day-slots')
  getDaySlots(
    @Query() query: DaySlotsDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.getDaySlots(query, currentUser);
  }

  @Get()
  findAll(
    @Query() query: QueryAppointmentsDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.findAll(query, currentUser);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.findOne(id, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateAppointmentDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.create(dto, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAppointmentDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.update(id, dto, currentUser);
  }

  @Roles(UserRole.CUSTOMER, UserRole.WORKSHOP_MANAGER)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.reservationsService.remove(id, currentUser);
  }
}
