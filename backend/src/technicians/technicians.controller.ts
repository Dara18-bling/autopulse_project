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
import { CreateTechnicianDto } from './dto/create-technician.dto';
import { QueryTechniciansDto } from './dto/query-technicians.dto';
import { UpdateTechnicianDto } from './dto/update-technician.dto';
import { TechniciansService } from './technicians.service';

@Controller('technicians')
export class TechniciansController {
  constructor(private readonly techniciansService: TechniciansService) {}

  @Get()
  findAll(
    @Query() query: QueryTechniciansDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.techniciansService.findAll(query, currentUser);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.techniciansService.findOne(id, currentUser);
  }

  @Get(':id/availability')
  getAvailability(
    @Param('id', ParseIntPipe) id: number,
    @Query('date') date?: string,
  ) {
    return this.techniciansService.getAvailability(id, date);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTechnicianDto) {
    return this.techniciansService.create(dto);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTechnicianDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.techniciansService.update(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.techniciansService.remove(id);
  }
}
