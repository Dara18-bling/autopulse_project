import {
  Body,
  Controller,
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
import { BillingService } from './billing.service';
import {
  CreateInvoiceDto,
  QueryInvoicesDto,
  QueryPaymentsDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/billing.dto';

@Controller()
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.CUSTOMER)
  @Get('invoices')
  findAllInvoices(
    @Query() query: QueryInvoicesDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.findAllInvoices(query, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.CUSTOMER)
  @Get('invoices/:id')
  findOneInvoice(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.findOneInvoice(id, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Get('appointments/:appointmentId/invoice-preview')
  previewInvoice(
    @Param('appointmentId', ParseIntPipe) appointmentId: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.previewInvoice(appointmentId, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Post('invoices')
  @HttpCode(HttpStatus.CREATED)
  createInvoice(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.createInvoice(dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER)
  @Patch('invoices/:id')
  updateInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateInvoiceDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.updateInvoice(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.CUSTOMER)
  @Get('invoices/:id/payments')
  getInvoicePayments(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.getInvoicePayments(id, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.CUSTOMER)
  @Post('invoices/:id/payments')
  @HttpCode(HttpStatus.CREATED)
  recordPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.recordPayment(id, dto, currentUser);
  }

  @Roles(UserRole.WORKSHOP_MANAGER, UserRole.CUSTOMER)
  @Get('payments')
  findAllPayments(
    @Query() query: QueryPaymentsDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.billingService.findAllPayments(query, currentUser);
  }
}
