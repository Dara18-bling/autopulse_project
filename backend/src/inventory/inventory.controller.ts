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
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import {
  QueryInventoryItemsDto,
  QueryInventoryTransactionsDto,
} from './dto/query-inventory.dto';
import { StockMovementDto } from './dto/stock-movement.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { InventoryService } from './inventory.service';

@Controller()
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Get('inventory-items/low-stock')
  findLowStock() {
    return this.inventoryService.findLowStock();
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Get('inventory-items')
  findAll(@Query() query: QueryInventoryItemsDto) {
    return this.inventoryService.findAll(query);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Get('inventory-items/:id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.inventoryService.findOne(id);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('inventory-items')
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateInventoryItemDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.inventoryService.create(dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Patch('inventory-items/:id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateInventoryItemDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.inventoryService.update(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Post('inventory-items/:id/stock-movement')
  @HttpCode(HttpStatus.OK)
  recordStockMovement(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: StockMovementDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.inventoryService.recordStockMovement(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Delete('inventory-items/:id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.inventoryService.remove(id);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.TECHNICIAN)
  @Get('inventory-transactions')
  findTransactions(
    @Query() query: QueryInventoryTransactionsDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.inventoryService.findTransactions(query, currentUser);
  }
}
