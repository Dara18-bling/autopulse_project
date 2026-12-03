import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryFailedError, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import {
  AppointmentStatus,
  PaymentStatus,
  ServiceProgress,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { Appointment } from '../reservations/entities/appointment.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import {
  CreateInvoiceDto,
  QueryInvoicesDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/billing.dto';
import { Invoice } from './entities/invoice.entity';
import { Payment } from './entities/payment.entity';
import {
  centsToAmount,
  roundHalfUp,
  sumLineItemsInCents,
  toCents,
  toHundredths,
} from './money';

const INVOICE_DETAIL_RELATIONS: string[] = [
  'appointment',
  'appointment.customer',
  'appointment.vehicle',
  'appointment.serviceType',
  'appointment.appointmentItems',
  'appointment.appointmentItems.inventoryItem',
  'payments',
  'payments.recordedBy',
];

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepository: Repository<Invoice>,
    @InjectRepository(Payment)
    private readonly paymentRepository: Repository<Payment>,
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    private readonly dataSource: DataSource,
  ) {}

  private computeLaborCost(appt: Appointment, override?: number) {
    const basePriceCents = toCents(appt.basePriceSnapshot ?? appt.serviceType?.basePrice ?? 0);
    if (override !== undefined) {
      return centsToAmount(toCents(override));
    }

    const laborHoursHundredths = toHundredths(appt.laborHours ?? 0);
    const estimatedDuration = BigInt(
      Number(appt.estimatedDurationSnapshot ?? appt.serviceType?.estimatedDuration ?? 0),
    );
    if (
      laborHoursHundredths <= 0n ||
      estimatedDuration <= 0n ||
      basePriceCents <= 0n
    ) {
      return centsToAmount(basePriceCents);
    }

    const laborCostCents = roundHalfUp(
      basePriceCents * laborHoursHundredths * 60n,
      estimatedDuration * 100n,
    );
    return centsToAmount(laborCostCents);
  }

  private withComputedBalances(invoice: Invoice) {
    const payments = invoice.payments ?? [];
    const amountPaidCents = payments.reduce(
      (sum, payment) => sum + toCents(payment.amount),
      0n,
    );
    const totalAmountCents = toCents(invoice.totalAmount);
    const outstandingBalanceCents =
      invoice.paymentStatus === PaymentStatus.VOIDED
        ? 0n
        : totalAmountCents > amountPaidCents
          ? totalAmountCents - amountPaidCents
          : 0n;

    return {
      ...invoice,
      amountPaid: centsToAmount(amountPaidCents),
      outstandingBalance: centsToAmount(outstandingBalanceCents),
    };
  }

  async createInvoice(dto: CreateInvoiceDto) {
    return this.dataSource.transaction(async (manager) => {
      const appt = await manager.findOne(Appointment, {
        where: { appointmentId: dto.appointmentId },
        relations: ['serviceType', 'appointmentItems', 'invoice'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!appt) {
        throw new NotFoundException(
          `Appointment #${dto.appointmentId} not found.`,
        );
      }

      if (appt.invoice) {
        throw new ConflictException(
          `An invoice already exists for appointment #${dto.appointmentId}.`,
        );
      }

      const eligible =
        appt.status === AppointmentStatus.COMPLETED ||
        appt.serviceProgress === ServiceProgress.COMPLETED ||
        appt.serviceProgress === ServiceProgress.RELEASED;

      if (!eligible) {
        throw new ConflictException(
          'Invoice cannot be created until the service appointment is completed.',
        );
      }

      const itemsCostCents = sumLineItemsInCents(appt.appointmentItems ?? []);

      const laborCostCents = toCents(this.computeLaborCost(appt, dto.laborCost));
      const totalAmountCents = laborCostCents + itemsCostCents;
      const laborCost = centsToAmount(laborCostCents);
      const itemsCost = centsToAmount(itemsCostCents);
      const totalAmount = centsToAmount(totalAmountCents);

      const invoice = manager.create(Invoice, {
        appointmentId: appt.appointmentId,
        invoiceDate: new Date(),
        laborCost,
        itemsCost,
        totalAmount,
        paymentStatus:
          totalAmountCents === 0n ? PaymentStatus.PAID : PaymentStatus.UNPAID,
        paymentMethod: null,
        paidAt: totalAmountCents === 0n ? new Date() : null,
      });

      const saved = await manager.save(Invoice, invoice);
      const full = await manager.findOne(Invoice, {
        where: { invoiceId: saved.invoiceId },
        relations: INVOICE_DETAIL_RELATIONS,
      });
      return this.withComputedBalances(full!);
    });
  }

  async findAllInvoices(
    query: QueryInvoicesDto,
    currentUser: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.invoiceRepository
      .createQueryBuilder('invoice')
      .leftJoinAndSelect('invoice.appointment', 'appointment')
      .leftJoinAndSelect('appointment.customer', 'customer')
      .leftJoinAndSelect('appointment.vehicle', 'vehicle')
      .leftJoinAndSelect('appointment.serviceType', 'serviceType')
      .leftJoinAndSelect('invoice.payments', 'payments');

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('appointment.customerUserId = :customerUserId', {
        customerUserId: currentUser.userId,
      });
    }

    if (query.paymentStatus) {
      qb.andWhere('invoice.paymentStatus = :paymentStatus', {
        paymentStatus: query.paymentStatus,
      });
    }
    if (query.appointmentId) {
      qb.andWhere('invoice.appointmentId = :appointmentId', {
        appointmentId: query.appointmentId,
      });
    }

    qb.orderBy('invoice.invoiceDate', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      data: protectUserContacts(
        items.map((inv) => this.withComputedBalances(inv)),
        currentUser,
      ),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOneInvoice(invoiceId: number, currentUser: AuthenticatedUser) {
    const invoice = await this.invoiceRepository.findOne({
      where: { invoiceId },
      relations: INVOICE_DETAIL_RELATIONS,
    });
    if (!invoice) {
      throw new NotFoundException(`Invoice #${invoiceId} not found.`);
    }

    if (
      currentUser.role === UserRole.CUSTOMER &&
      invoice.appointment?.customerUserId !== currentUser.userId
    ) {
      throw new ForbiddenException(
        'You do not have permission to view this invoice.',
      );
    }

    return protectUserContacts(this.withComputedBalances(invoice), currentUser);
  }

  async updateInvoice(
    invoiceId: number,
    dto: UpdateInvoiceDto,
    currentUser: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await manager.findOne(Invoice, {
        where: { invoiceId },
        relations: ['payments', 'appointment', 'appointment.appointmentItems'],
        lock: { mode: 'pessimistic_write' },
      });
      if (!invoice) {
        throw new NotFoundException(`Invoice #${invoiceId} not found.`);
      }

      if (invoice.paymentStatus === PaymentStatus.VOIDED) {
        throw new ConflictException('Voided invoices cannot be modified.');
      }

      const paidAmountCents = (invoice.payments ?? []).reduce(
        (sum, payment) => sum + toCents(payment.amount),
        0n,
      );

      if (dto.paymentStatus === PaymentStatus.VOIDED) {
        if (paidAmountCents > 0n) {
          throw new ConflictException(
            'Cannot void an invoice that already has recorded payments.',
          );
        }
        invoice.paymentStatus = PaymentStatus.VOIDED;
      } else if (dto.paymentStatus !== undefined) {
        if (
          dto.paymentStatus === PaymentStatus.PAID &&
          paidAmountCents < toCents(invoice.totalAmount)
        ) {
          throw new BadRequestException(
            'An invoice can only be marked PAID when its outstanding balance reaches zero via recorded payments.',
          );
        }
        if (
          dto.paymentStatus === PaymentStatus.PARTIALLY_PAID &&
          (paidAmountCents <= 0n ||
            paidAmountCents >= toCents(invoice.totalAmount))
        ) {
          throw new BadRequestException(
            'PARTIALLY_PAID status requires recorded payments greater than 0 and less than totalAmount.',
          );
        }
      }

      if (dto.laborCost !== undefined) {
        if (paidAmountCents > 0n) {
          throw new ConflictException(
            'Cannot modify laborCost after payments have been recorded.',
          );
        }
        const items = await manager.find(AppointmentItem, {
          where: { appointmentId: invoice.appointmentId },
        });
        const itemsCostCents = sumLineItemsInCents(items);
        const laborCostCents = toCents(dto.laborCost);
        invoice.laborCost = centsToAmount(laborCostCents);
        invoice.itemsCost = centsToAmount(itemsCostCents);
        invoice.totalAmount = centsToAmount(laborCostCents + itemsCostCents);
      }

      if (dto.paymentMethod !== undefined) {
        invoice.paymentMethod = dto.paymentMethod;
      }

      await manager.save(Invoice, invoice);
      const full = await manager.findOne(Invoice, {
        where: { invoiceId },
        relations: INVOICE_DETAIL_RELATIONS,
      });
      return protectUserContacts(
        this.withComputedBalances(full!),
        currentUser,
      );
    });
  }

  async getInvoicePayments(
    invoiceId: number,
    currentUser: AuthenticatedUser,
  ) {
    const invoice = await this.findOneInvoice(invoiceId, currentUser);
    return {
      invoiceId: invoice.invoiceId,
      totalAmount: invoice.totalAmount,
      amountPaid: invoice.amountPaid,
      outstandingBalance: invoice.outstandingBalance,
      paymentStatus: invoice.paymentStatus,
      payments: invoice.payments ?? [],
    };
  }

  async recordPayment(
    invoiceId: number,
    dto: RecordPaymentDto,
    currentUser: AuthenticatedUser,
  ) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const invoice = await manager.findOne(Invoice, {
          where: { invoiceId },
          relations: ['payments'],
          lock: { mode: 'pessimistic_write' },
        });
        if (!invoice) {
          throw new NotFoundException(`Invoice #${invoiceId} not found.`);
        }

        if (invoice.paymentStatus === PaymentStatus.VOIDED) {
          throw new ConflictException('Cannot record payment on a voided invoice.');
        }
        if (invoice.paymentStatus === PaymentStatus.PAID) {
          throw new ConflictException('Invoice is already fully paid.');
        }

        const alreadyPaidCents = (invoice.payments ?? []).reduce(
          (sum, payment) => sum + toCents(payment.amount),
          0n,
        );
        const totalAmountCents = toCents(invoice.totalAmount);
        const outstandingBalanceCents = totalAmountCents - alreadyPaidCents;
        const paymentAmountCents = toCents(dto.amount);

        if (paymentAmountCents > outstandingBalanceCents) {
          throw new BadRequestException(
            `Payment amount (${centsToAmount(paymentAmountCents)}) exceeds outstanding balance (${centsToAmount(outstandingBalanceCents)}).`,
          );
        }

        const payment = manager.create(Payment, {
          invoiceId: invoice.invoiceId,
          amount: centsToAmount(paymentAmountCents),
          paymentMethod: dto.paymentMethod,
          paymentDate: new Date(),
          referenceNumber: dto.referenceNumber?.trim() || null,
          recordedByUserId: currentUser.userId,
          notes: dto.notes?.trim() || null,
        });
        const savedPayment = await manager.save(Payment, payment);

        const newPaidTotalCents = alreadyPaidCents + paymentAmountCents;
        const newBalanceCents = totalAmountCents - newPaidTotalCents;

        invoice.paymentMethod = dto.paymentMethod;
        if (newBalanceCents <= 0n) {
          invoice.paymentStatus = PaymentStatus.PAID;
          invoice.paidAt = new Date();
        } else {
          invoice.paymentStatus = PaymentStatus.PARTIALLY_PAID;
        }

        await manager.save(Invoice, invoice);

        const full = await manager.findOne(Invoice, {
          where: { invoiceId },
          relations: INVOICE_DETAIL_RELATIONS,
        });
        return {
          payment: savedPayment,
          invoice: protectUserContacts(
            this.withComputedBalances(full!),
            currentUser,
          ),
        };
      });
    } catch (error) {
      if (
        process.env.NODE_ENV === 'development' &&
        error instanceof QueryFailedError
      ) {
        const driverError = (error as QueryFailedError & {
          driverError?: { code?: string; sqlMessage?: string };
        }).driverError;
        const sql = error.query;
        const operation = sql.trim().split(/\s+/).slice(0, 3).join(' ');
        const sqlMessage =
          driverError?.sqlMessage ?? 'Driver did not provide sqlMessage.';
        const safeSqlMessage = sqlMessage.replace(
          /'(?:\\.|''|[^'])*'/g,
          "'[REDACTED]'",
        );
        const constraint = safeSqlMessage.match(
          /CONSTRAINT [`'\"]([^`'\"]+)[`'\"]/i,
        )?.[1];

        this.logger.error([
          'Payment transaction database query failed.',
          `invoiceId: ${invoiceId}`,
          `recordedByUserId: ${currentUser.userId}`,
          `operation: ${operation}`,
          `mysqlErrorCode: ${driverError?.code ?? 'UNKNOWN'}`,
          `constraint: ${constraint ?? 'UNKNOWN'}`,
          `sqlMessage: ${safeSqlMessage}`,
          `sql: ${sql}`,
        ].join('\n'));
      }
      throw error;
    }
  }

  async findAllPayments(
    query: PaginationQueryDto,
    currentUser: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.paymentRepository
      .createQueryBuilder('payment')
      .leftJoinAndSelect('payment.invoice', 'invoice')
      .leftJoinAndSelect('invoice.appointment', 'appointment')
      .leftJoinAndSelect('appointment.vehicle', 'vehicle')
      .leftJoinAndSelect('appointment.customer', 'customer')
      .leftJoinAndSelect('payment.recordedBy', 'recordedBy');

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('appointment.customerUserId = :customerUserId', {
        customerUserId: currentUser.userId,
      });
    }

    qb.orderBy('payment.paymentDate', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data: protectUserContacts(data, currentUser),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
