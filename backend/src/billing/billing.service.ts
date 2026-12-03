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
  InventoryTransactionType,
  PaymentStatus,
  ServiceProgress,
  UserRole,
} from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { Appointment } from '../reservations/entities/appointment.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import {
  CreateInvoiceDto,
  QueryInvoicesDto,
  QueryPaymentsDto,
  RecordPaymentDto,
  UpdateInvoiceDto,
} from './dto/billing.dto';
import { Invoice } from './entities/invoice.entity';
import { InvoiceAdditionalItem } from './entities/invoice-additional-item.entity';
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
  'additionalItems',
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

  async createInvoice(
    dto: CreateInvoiceDto,
    currentUser: AuthenticatedUser,
  ) {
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

      const requestedItems = new Map<number, number>();
      for (const line of dto.additionalItems ?? []) {
        if (!Number.isInteger(line.quantity) || line.quantity < 1) {
          throw new BadRequestException(
            'Purchased item quantity must be a whole number greater than zero.',
          );
        }
        requestedItems.set(
          line.itemId,
          Number(((requestedItems.get(line.itemId) ?? 0) + line.quantity).toFixed(2)),
        );
      }
      const purchasedItems: Array<{
        item: InventoryItem;
        quantity: number;
        unitPrice: number;
        lineTotal: number;
      }> = [];
      let additionalItemsCostCents = 0n;
      for (const [itemId, quantity] of [...requestedItems].sort(([a], [b]) => a - b)) {
        if (!Number.isInteger(quantity) || quantity < 1) {
          throw new BadRequestException(
            'Purchased item quantity must be a whole number greater than zero.',
          );
        }
        const item = await manager.findOne(InventoryItem, {
          where: { itemId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!item || !item.isActive) {
          throw new NotFoundException(`Active inventory item #${itemId} not found.`);
        }
        if (Number(item.quantityInStock) < quantity) {
          throw new ConflictException(
            `Insufficient stock for "${item.itemName}". Available: ${Number(item.quantityInStock)}, requested: ${quantity}.`,
          );
        }
        const lineTotalCents = roundHalfUp(
          toCents(item.unitCost) * toHundredths(quantity),
          100n,
        );
        const lineTotal = centsToAmount(lineTotalCents);
        additionalItemsCostCents += lineTotalCents;
        purchasedItems.push({
          item,
          quantity,
          unitPrice: Number(item.unitCost),
          lineTotal,
        });
      }

      const laborCostCents = toCents(this.computeLaborCost(appt, dto.laborCost));
      const totalAmountCents =
        laborCostCents + itemsCostCents + additionalItemsCostCents;
      const laborCost = centsToAmount(laborCostCents);
      const itemsCost = centsToAmount(itemsCostCents);
      const additionalItemsCost = centsToAmount(additionalItemsCostCents);
      const totalAmount = centsToAmount(totalAmountCents);

      const invoice = manager.create(Invoice, {
        appointmentId: appt.appointmentId,
        invoiceDate: new Date(),
        laborCost,
        itemsCost,
        additionalItemsCost,
        totalAmount,
        paymentStatus:
          totalAmountCents === 0n ? PaymentStatus.PAID : PaymentStatus.UNPAID,
        paymentMethod: null,
        paidAt: totalAmountCents === 0n ? new Date() : null,
      });

      const saved = await manager.save(Invoice, invoice);
      for (const purchased of purchasedItems) {
        purchased.item.quantityInStock = Number(
          (Number(purchased.item.quantityInStock) - purchased.quantity).toFixed(2),
        );
        await manager.save(InventoryItem, purchased.item);
        await manager.save(
          InventoryTransaction,
          manager.create(InventoryTransaction, {
            itemId: purchased.item.itemId,
            transactionType: InventoryTransactionType.SALE,
            quantity: purchased.quantity,
            transactionDate: new Date(),
            responsibleUserId: currentUser.userId,
            appointmentId: appt.appointmentId,
            invoiceId: saved.invoiceId,
            notes: `Customer purchase on invoice #${saved.invoiceId}.`,
          }),
        );
        await manager.save(
          InvoiceAdditionalItem,
          manager.create(InvoiceAdditionalItem, {
            invoiceId: saved.invoiceId,
            itemId: purchased.item.itemId,
            skuSnapshot: purchased.item.sku,
            itemNameSnapshot: purchased.item.itemName,
            quantity: purchased.quantity,
            unitPrice: purchased.unitPrice,
            lineTotal: purchased.lineTotal,
          }),
        );
      }
      const full = await manager.findOne(Invoice, {
        where: { invoiceId: saved.invoiceId },
        relations: INVOICE_DETAIL_RELATIONS,
      });
      return this.withComputedBalances(full!);
    });
  }

  async previewInvoice(appointmentId: number, currentUser: AuthenticatedUser) {
    const appointment = await this.appointmentRepository.findOne({
      where: { appointmentId },
      relations: [
        'customer',
        'vehicle',
        'serviceType',
        'appointmentItems',
        'appointmentItems.inventoryItem',
        'invoice',
      ],
    });
    if (!appointment) {
      throw new NotFoundException(`Appointment #${appointmentId} not found.`);
    }
    const eligible =
      appointment.status === AppointmentStatus.COMPLETED ||
      appointment.serviceProgress === ServiceProgress.COMPLETED ||
      appointment.serviceProgress === ServiceProgress.RELEASED;
    if (!eligible) {
      throw new ConflictException('Invoice details are available after service completion.');
    }

    const invoice = appointment.invoice
      ? await this.invoiceRepository.findOne({
          where: { invoiceId: appointment.invoice.invoiceId },
          relations: INVOICE_DETAIL_RELATIONS,
        })
      : null;
    const serviceFee = invoice?.laborCost ?? this.computeLaborCost(appointment);
    const partsSubtotal =
      invoice?.itemsCost ??
      centsToAmount(sumLineItemsInCents(appointment.appointmentItems ?? []));
    const additionalItems = invoice?.additionalItems ?? [];
    const additionalItemsSubtotal =
      invoice?.additionalItemsCost ??
      centsToAmount(
        additionalItems.reduce((sum, item) => sum + toCents(item.lineTotal), 0n),
      );
    const totalAmount =
      invoice?.totalAmount ??
      centsToAmount(
        toCents(serviceFee) + toCents(partsSubtotal) + toCents(additionalItemsSubtotal),
      );
    const amountPaid = invoice
      ? this.withComputedBalances(invoice).amountPaid
      : 0;

    return {
      appointment: protectUserContacts(appointment, currentUser),
      invoice: invoice ? this.withComputedBalances(invoice) : null,
      serviceFee,
      partsSubtotal,
      additionalItems,
      additionalItemsSubtotal,
      totalAmount,
      amountPaid,
      outstandingBalance: invoice
        ? this.withComputedBalances(invoice).outstandingBalance
        : totalAmount,
      paymentStatus: invoice?.paymentStatus ?? PaymentStatus.UNPAID,
    };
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

    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere(
        '(CAST(invoice.invoiceId AS CHAR) LIKE :term OR CAST(invoice.appointmentId AS CHAR) LIKE :term OR customer.fullName LIKE :term OR customer.email LIKE :term OR vehicle.plateNumber LIKE :term OR vehicle.make LIKE :term OR vehicle.model LIKE :term)',
        { term },
      );
    }
    if (query.vehicle?.trim()) {
      qb.andWhere(
        '(vehicle.plateNumber LIKE :vehicle OR vehicle.make LIKE :vehicle OR vehicle.model LIKE :vehicle)',
        { vehicle: `%${query.vehicle.trim()}%` },
      );
    }
    if (query.dateFrom) {
      qb.andWhere('invoice.invoiceDate >= :dateFrom', { dateFrom: query.dateFrom });
    }
    if (query.dateTo) {
      qb.andWhere('invoice.invoiceDate < DATE_ADD(:dateTo, INTERVAL 1 DAY)', {
        dateTo: query.dateTo,
      });
    }

    if (query.sort === 'RECENT') {
      qb.orderBy('invoice.invoiceDate', 'DESC').addOrderBy('invoice.invoiceId', 'ASC');
    } else {
      qb.orderBy('invoice.invoiceId', 'ASC');
    }
    qb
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
        relations: [
          'payments',
          'additionalItems',
          'appointment',
          'appointment.appointmentItems',
        ],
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
        invoice.totalAmount = centsToAmount(
          laborCostCents + itemsCostCents + toCents(invoice.additionalItemsCost ?? 0),
        );
      }

      if (dto.additionalItems?.length) {
        if (
          invoice.paymentStatus !== PaymentStatus.UNPAID ||
          paidAmountCents > 0n
        ) {
          throw new ConflictException(
            'Additional items can only be added to an unpaid invoice.',
          );
        }
        const requestedItems = new Map<number, number>();
        for (const line of dto.additionalItems) {
          if (!Number.isInteger(line.quantity) || line.quantity < 1) {
            throw new BadRequestException(
              'Purchased item quantity must be a whole number greater than zero.',
            );
          }
          requestedItems.set(
            line.itemId,
            (requestedItems.get(line.itemId) ?? 0) + line.quantity,
          );
        }

        let addedItemsCostCents = 0n;
        for (const [itemId, quantity] of [...requestedItems].sort(([a], [b]) => a - b)) {
          const item = await manager.findOne(InventoryItem, {
            where: { itemId },
            lock: { mode: 'pessimistic_write' },
          });
          if (!item || !item.isActive) {
            throw new NotFoundException(`Active inventory item #${itemId} not found.`);
          }
          if (Number(item.quantityInStock) < quantity) {
            throw new ConflictException(
              `Insufficient stock for "${item.itemName}". Available: ${Number(item.quantityInStock)}, requested: ${quantity}.`,
            );
          }
          const lineTotalCents = toCents(item.unitCost) * BigInt(quantity);
          addedItemsCostCents += lineTotalCents;
          item.quantityInStock = Number(
            (Number(item.quantityInStock) - quantity).toFixed(2),
          );
          await manager.save(InventoryItem, item);
          await manager.save(
            InventoryTransaction,
            manager.create(InventoryTransaction, {
              itemId,
              transactionType: InventoryTransactionType.SALE,
              quantity,
              transactionDate: new Date(),
              responsibleUserId: currentUser.userId,
              appointmentId: invoice.appointmentId,
              invoiceId: invoice.invoiceId,
              notes: `Customer purchase on invoice #${invoice.invoiceId}.`,
            }),
          );
          await manager.save(
            InvoiceAdditionalItem,
            manager.create(InvoiceAdditionalItem, {
              invoiceId: invoice.invoiceId,
              itemId,
              skuSnapshot: item.sku,
              itemNameSnapshot: item.itemName,
              quantity,
              unitPrice: Number(item.unitCost),
              lineTotal: centsToAmount(lineTotalCents),
            }),
          );
        }
        invoice.additionalItemsCost = centsToAmount(
          toCents(invoice.additionalItemsCost ?? 0) + addedItemsCostCents,
        );
        invoice.totalAmount = centsToAmount(
          toCents(invoice.totalAmount) + addedItemsCostCents,
        );
      }

      if (dto.paymentMethod !== undefined) {
        invoice.paymentMethod = dto.paymentMethod;
      }

      await manager.update(Invoice, invoice.invoiceId, {
        laborCost: invoice.laborCost,
        itemsCost: invoice.itemsCost,
        additionalItemsCost: invoice.additionalItemsCost,
        totalAmount: invoice.totalAmount,
        paymentStatus: invoice.paymentStatus,
        paymentMethod: invoice.paymentMethod,
        paidAt: invoice.paidAt,
      });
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
        const [databaseRow] = await manager.query(
          'SELECT DATABASE() AS databaseName',
        );
        const invoice = await manager.findOne(Invoice, {
          where: { invoiceId },
          relations: ['payments', 'appointment'],
          lock: { mode: 'pessimistic_write' },
        });
        if (!invoice) {
          if (process.env.NODE_ENV === 'development') {
            this.logger.warn(
              `Payment transaction could not find invoiceId=${invoiceId} in database=${databaseRow?.databaseName ?? 'unknown'}.`,
            );
          }
          throw new NotFoundException(`Invoice #${invoiceId} not found.`);
        }

        if (
          currentUser.role === UserRole.CUSTOMER &&
          invoice.appointment?.customerUserId !== currentUser.userId
        ) {
          throw new ForbiddenException(
            'You do not have permission to pay this invoice.',
          );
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
        if (
          currentUser.role === UserRole.CUSTOMER &&
          paymentAmountCents !== outstandingBalanceCents
        ) {
          throw new BadRequestException(
            'Customers must pay the full outstanding invoice balance.',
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
        if (process.env.NODE_ENV === 'development') {
          this.logger.log(
            `Recording payment: database=${databaseRow?.databaseName ?? 'unknown'}, ` +
              `requestedInvoiceId=${invoiceId}, resolvedInvoiceId=${invoice.invoiceId}, ` +
              `authenticatedUserId=${currentUser.userId}`,
          );
        }
        const savedPayment = await manager.save(Payment, payment);
        const orReference = `OR-${payment.paymentDate.getFullYear()}-${String(savedPayment.paymentId).padStart(4, '0')}`;
        await manager.update(Payment, savedPayment.paymentId, {
          referenceNumber: orReference,
        });
        savedPayment.referenceNumber = orReference;

        const newPaidTotalCents = alreadyPaidCents + paymentAmountCents;
        const newBalanceCents = totalAmountCents - newPaidTotalCents;

        const invoiceUpdate: Partial<Invoice> = {
          paymentMethod: dto.paymentMethod,
        };
        if (newBalanceCents <= 0n) {
          invoiceUpdate.paymentStatus = PaymentStatus.PAID;
          invoiceUpdate.paidAt = new Date();
        } else {
          invoiceUpdate.paymentStatus = PaymentStatus.PARTIALLY_PAID;
        }

        // Saving the loaded invoice would also persist its inverse `payments`
        // collection. That collection predates the new payment above, so
        // TypeORM can treat the inserted payment as an orphan and set its
        // non-nullable invoiceId to NULL. Update only the invoice columns here.
        await manager.update(Invoice, invoice.invoiceId, invoiceUpdate);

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
    query: QueryPaymentsDto,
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
      .leftJoinAndSelect('appointment.serviceType', 'serviceType')
      .leftJoinAndSelect('payment.recordedBy', 'recordedBy');

    if (query.paymentStatus) {
      qb.andWhere('invoice.paymentStatus = :paymentStatus', {
        paymentStatus: query.paymentStatus,
      });
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere(
        '(CAST(payment.paymentId AS CHAR) LIKE :term OR CAST(invoice.invoiceId AS CHAR) LIKE :term OR customer.fullName LIKE :term OR customer.email LIKE :term OR vehicle.plateNumber LIKE :term OR vehicle.make LIKE :term OR vehicle.model LIKE :term)',
        { term },
      );
    }
    if (query.vehicle?.trim()) {
      qb.andWhere(
        '(vehicle.plateNumber LIKE :vehicle OR vehicle.make LIKE :vehicle OR vehicle.model LIKE :vehicle)',
        { vehicle: `%${query.vehicle.trim()}%` },
      );
    }
    if (query.dateFrom) {
      qb.andWhere('payment.paymentDate >= :dateFrom', { dateFrom: query.dateFrom });
    }
    if (query.dateTo) {
      qb.andWhere('payment.paymentDate < DATE_ADD(:dateTo, INTERVAL 1 DAY)', {
        dateTo: query.dateTo,
      });
    }

    if (currentUser.role === UserRole.CUSTOMER) {
      qb.andWhere('appointment.customerUserId = :customerUserId', {
        customerUserId: currentUser.userId,
      });
    }

    if (query.sort === 'RECENT') {
      qb.orderBy('payment.paymentDate', 'DESC').addOrderBy('payment.paymentId', 'ASC');
    } else {
      qb.orderBy('payment.paymentId', 'ASC');
    }
    qb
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
