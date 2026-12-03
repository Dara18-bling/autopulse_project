import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { getMetadataArgsStorage } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AppointmentStatus, PaymentMethod, PaymentStatus, ServiceProgress, UserRole } from '../common/enums/autopulse.enums';
import { Appointment } from '../reservations/entities/appointment.entity';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryTransaction } from '../inventory/entities/inventory-transaction.entity';
import { Invoice } from './entities/invoice.entity';
import { InvoiceAdditionalItem } from './entities/invoice-additional-item.entity';
import { Payment } from './entities/payment.entity';
import { BillingService } from './billing.service';

describe('BillingService', () => {
  let service: BillingService;
  let transactionManager: any;
  let transactionDataSource: any;
  let invoiceRepository: any;
  let paymentRepository: any;

  const managerUser: AuthenticatedUser = {
    userId: 1,
    email: 'manager@example.com',
    fullName: 'Manager',
    role: UserRole.WORKSHOP_MANAGER,
  };
  const customer: AuthenticatedUser = {
    userId: 2,
    email: 'owner@example.com',
    fullName: 'Owner',
    role: UserRole.CUSTOMER,
  };

  const appointment = (overrides: Record<string, unknown> = {}) => ({
    appointmentId: 11,
    customerUserId: 2,
    status: AppointmentStatus.COMPLETED,
    serviceProgress: ServiceProgress.RELEASED,
    laborHours: 2,
    serviceType: { basePrice: 1000, estimatedDuration: 60 },
    appointmentItems: [{ quantityUsed: 2, unitCostAtUse: 150 }],
    invoice: null,
    ...overrides,
  });

  beforeEach(async () => {
    invoiceRepository = { findOne: jest.fn() };
    paymentRepository = { find: jest.fn(), createQueryBuilder: jest.fn() };
    transactionManager = {
      query: jest.fn().mockResolvedValue([{ databaseName: 'autopulse_db' }]),
      findOne: jest.fn(),
      find: jest.fn(),
      update: jest.fn(),
      create: jest.fn((_entity: any, value: any) => ({ ...value })),
      save: jest.fn(async (_entity: any, value: any) => ({ ...value })),
    };
    transactionDataSource = {
      transaction: jest.fn(async (callback: any) => callback(transactionManager)),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: getRepositoryToken(Invoice), useValue: invoiceRepository },
        { provide: getRepositoryToken(Payment), useValue: paymentRepository },
        { provide: getRepositoryToken(Appointment), useValue: { findOne: jest.fn() } },
        {
          provide: DataSource,
          useValue: transactionDataSource,
        },
      ],
    }).compile();
    service = moduleRef.get(BillingService);
  });

  it('disables orphan removal for invoice payments so incomplete collections cannot null their invoiceId', () => {
    const paymentsRelation = getMetadataArgsStorage().relations.find(
      (relation) => relation.target === Invoice && relation.propertyName === 'payments',
    );

    expect(paymentsRelation?.options.orphanedRowAction).toBe('disable');
  });

  it('computes labor from recorded hours, adds parts cost and rejects duplicates', async () => {
    const appt: any = appointment();
    transactionManager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Appointment) return appt;
      return {
        invoiceId: 5,
        appointmentId: 11,
        laborCost: 2000,
        itemsCost: 300,
        totalAmount: 2300,
        paymentStatus: PaymentStatus.UNPAID,
        payments: [],
      };
    });

    const result = await service.createInvoice({ appointmentId: 11 }, managerUser);
    expect(result.laborCost).toBe(2000);
    expect(result.itemsCost).toBe(300);
    expect(result.totalAmount).toBe(2300);
    expect(result.paymentStatus).toBe(PaymentStatus.UNPAID);

    appt.invoice = { invoiceId: 5 };
    await expect(
      service.createInvoice({ appointmentId: 11 }, managerUser),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to invoice an appointment that is not completed', async () => {
    transactionManager.findOne.mockResolvedValue(
      appointment({ status: AppointmentStatus.PENDING, serviceProgress: null }),
    );
    await expect(
      service.createInvoice({ appointmentId: 11 }, managerUser),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('adds purchased items at the current inventory price and deducts only those quantities', async () => {
    const appt: any = appointment({
      appointmentItems: [{ itemId: 31, quantityUsed: 2, unitCostAtUse: 150 }],
    });
    const inventoryItem: any = {
      itemId: 31,
      sku: 'OIL-1L',
      itemName: 'Engine Oil 1L',
      unitCost: 500,
      quantityInStock: 10,
      isActive: true,
    };
    const savedRecords: Array<{ entity: any; value: any }> = [];
    transactionManager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Appointment) return appt;
      if (entity === InventoryItem) return inventoryItem;
      return {
        invoiceId: 44,
        appointmentId: 11,
        laborCost: 2000,
        itemsCost: 300,
        additionalItemsCost: 1000,
        totalAmount: 3300,
        paymentStatus: PaymentStatus.UNPAID,
        payments: [],
        additionalItems: [],
      };
    });
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      savedRecords.push({ entity, value: { ...value } });
      return entity === Invoice ? { invoiceId: 44, ...value } : value;
    });

    const result = await service.createInvoice({
      appointmentId: 11,
      additionalItems: [{ itemId: 31, quantity: 2 }],
    }, managerUser);

    expect(result.totalAmount).toBe(3300);
    expect(inventoryItem.quantityInStock).toBe(8);
    expect(savedRecords.filter(({ entity }) => entity === InventoryItem)).toHaveLength(1);
    expect(savedRecords.find(({ entity }) => entity === InventoryItem)?.value.quantityInStock).toBe(8);
    expect(savedRecords.find(({ entity }) => entity === InvoiceAdditionalItem)?.value).toMatchObject({
      invoiceId: 44,
      itemId: 31,
      quantity: 2,
      unitPrice: 500,
      lineTotal: 1000,
    });
    expect(savedRecords.find(({ entity }) => entity === InventoryTransaction)?.value).toMatchObject({
      transactionType: 'SALE',
      quantity: 2,
      invoiceId: 44,
      appointmentId: 11,
      responsibleUserId: managerUser.userId,
    });
  });

  it('rejects additional purchases above stock before creating an invoice', async () => {
    transactionManager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Appointment) return appointment();
      if (entity === InventoryItem) {
        return {
          itemId: 31,
          itemName: 'Engine Oil 1L',
          unitCost: 500,
          quantityInStock: 1,
          isActive: true,
        };
      }
      return null;
    });

    await expect(service.createInvoice({
      appointmentId: 11,
      additionalItems: [{ itemId: 31, quantity: 2 }],
    }, managerUser)).rejects.toBeInstanceOf(ConflictException);
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('rejects fractional additional item quantities', async () => {
    transactionManager.findOne.mockResolvedValue(appointment());

    await expect(service.createInvoice({
      appointmentId: 11,
      additionalItems: [{ itemId: 31, quantity: 1.5 }],
    }, managerUser)).rejects.toBeInstanceOf(BadRequestException);
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('rolls invoice and stock changes back if a purchase history write fails', async () => {
    const appt: any = appointment();
    const inventoryItem: any = {
      itemId: 31,
      sku: 'OIL-1L',
      itemName: 'Engine Oil 1L',
      unitCost: 500,
      quantityInStock: 10,
      isActive: true,
    };
    const savedRecords: Array<{ entity: any; value: any }> = [];
    transactionManager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Appointment) return appt;
      if (entity === InventoryItem) return inventoryItem;
      return { invoiceId: 44 };
    });
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === InventoryTransaction) {
        throw new Error('simulated stock history failure');
      }
      savedRecords.push({ entity, value: { ...value } });
      return entity === Invoice ? { invoiceId: 44, ...value } : value;
    });
    transactionDataSource.transaction.mockImplementation(async (callback: any) => {
      const originalStock = inventoryItem.quantityInStock;
      const initialSaveCount = savedRecords.length;
      try {
        return await callback(transactionManager);
      } catch (error) {
        inventoryItem.quantityInStock = originalStock;
        savedRecords.splice(initialSaveCount);
        throw error;
      }
    });

    await expect(service.createInvoice({
      appointmentId: 11,
      additionalItems: [{ itemId: 31, quantity: 2 }],
    }, managerUser)).rejects.toThrow('simulated stock history failure');

    expect(inventoryItem.quantityInStock).toBe(10);
    expect(savedRecords).toHaveLength(0);
  });

  it('rejects payments greater than the outstanding balance', async () => {
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments: [],
    };
    transactionManager.findOne.mockResolvedValue(invoice);

    await expect(
      service.recordPayment(
        5,
        { amount: 3000, paymentMethod: PaymentMethod.CASH },
        managerUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('does not allow a customer to pay only part of an invoice', async () => {
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments: [],
      appointment: { customerUserId: customer.userId },
    };
    transactionManager.findOne.mockResolvedValue(invoice);

    await expect(service.recordPayment(
      5,
      { amount: 500, paymentMethod: PaymentMethod.CASH },
      customer,
    )).rejects.toThrow('Customers must pay the full outstanding invoice balance.');
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('prevents a customer from paying another customer’s invoice', async () => {
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments: [],
      appointment: { customerUserId: 999 },
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    await expect(service.recordPayment(
      5,
      { amount: 2300, paymentMethod: PaymentMethod.CASH },
      customer,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('allows a customer to pay the full balance on their own invoice', async () => {
    const payments: any[] = [];
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments,
      appointment: { customerUserId: customer.userId },
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) {
        const saved = { paymentId: 20, ...value };
        payments.push(saved);
        return saved;
      }
      return value;
    });
    transactionManager.update.mockImplementation(async (entity: any, _id: number, values: any) => {
      if (entity === Invoice) Object.assign(invoice, values);
      return { affected: 1 };
    });

    const result = await service.recordPayment(
      5,
      { amount: 2300, paymentMethod: PaymentMethod.CASH },
      customer,
    );

    expect(result.payment.invoiceId).toBe(5);
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PAID);
    expect(result.invoice.outstandingBalance).toBe(0);
  });

  it('keeps a partially paid invoice partially paid and computes balances', async () => {
    const payments: Array<{ amount: number }> = [];
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments,
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) {
        const saved = { paymentId: 25, ...value };
        payments.push(saved);
        return saved;
      }
      return value;
    });
    transactionManager.update.mockImplementation(async (_entity, _id, values) => {
      Object.assign(invoice, values);
      return { affected: 1 };
    });

    const result = await service.recordPayment(
      5,
      { amount: 500, paymentMethod: PaymentMethod.CASH },
      managerUser,
    );
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
    expect(result.invoice.amountPaid).toBe(500);
    expect(result.invoice.outstandingBalance).toBe(1800);
    expect(result.payment.referenceNumber).toBe(
      `OR-${new Date(result.payment.paymentDate).getFullYear()}-0025`,
    );
    expect(transactionManager.save).toHaveBeenCalledTimes(1);
    expect(transactionManager.save).toHaveBeenCalledWith(Payment, expect.objectContaining({ invoiceId: 5 }));
    expect(transactionManager.update).toHaveBeenCalledWith(
      Invoice,
      5,
      expect.objectContaining({ paymentStatus: PaymentStatus.PARTIALLY_PAID }),
    );
  });

  it('marks an invoice paid only when the balance reaches zero', async () => {
    const payments: Array<{ amount: number }> = [{ amount: 1800 }];
    const invoice = {
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.PARTIALLY_PAID,
      payments,
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) payments.push(value);
      return value;
    });
    transactionManager.update.mockImplementation(async (_entity, _id, values) => {
      Object.assign(invoice, values);
      return { affected: 1 };
    });

    const result = await service.recordPayment(
      5,
      { amount: 500, paymentMethod: PaymentMethod.BANK_TRANSFER },
      managerUser,
    );
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PAID);
    expect(result.invoice.amountPaid).toBe(2300);
    expect(result.invoice.outstandingBalance).toBe(0);
    expect(transactionManager.update).toHaveBeenCalledWith(
      Invoice,
      5,
      expect.objectContaining({ paymentStatus: PaymentStatus.PAID, paidAt: expect.any(Date) }),
    );
  });

  it('keeps new and existing payments attached to their invoices while recording payment', async () => {
    const existingPayment = { paymentId: 8, invoiceId: 4, amount: 1000 };
    const paymentForAnotherInvoice = { paymentId: 9, invoiceId: 3, amount: 250 };
    const paymentRows = [existingPayment, paymentForAnotherInvoice];
    const invoice = {
      invoiceId: 4,
      totalAmount: 10000,
      paymentStatus: PaymentStatus.PARTIALLY_PAID,
      payments: [existingPayment],
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) {
        const saved = { paymentId: 10, ...value };
        paymentRows.push(saved);
        invoice.payments.push(saved);
        return saved;
      }
      return value;
    });
    transactionManager.update.mockImplementation(async (_entity, _id, values) => {
      Object.assign(invoice, values);
      return { affected: 1 };
    });

    const result = await service.recordPayment(
      4,
      { amount: 5370, paymentMethod: PaymentMethod.CASH },
      managerUser,
    );

    expect(result.payment.invoiceId).toBe(4);
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
    expect(result.invoice.amountPaid).toBe(6370);
    expect(result.invoice.outstandingBalance).toBe(3630);
    expect(paymentRows.map(({ invoiceId }) => invoiceId)).toEqual([4, 3, 4]);
    expect(transactionManager.save).toHaveBeenCalledTimes(1);
    expect(transactionManager.save).toHaveBeenCalledWith(Payment, expect.objectContaining({ invoiceId: 4 }));
    expect(transactionManager.save).not.toHaveBeenCalledWith(Invoice, expect.anything());
    expect(transactionManager.update).toHaveBeenCalledWith(
      Invoice,
      4,
      expect.objectContaining({ paymentMethod: PaymentMethod.CASH }),
    );
  });

  it('rolls back the inserted payment and invoice fields if invoice update fails', async () => {
    const invoice = {
      invoiceId: 4,
      totalAmount: 10000,
      paymentStatus: PaymentStatus.UNPAID,
      paymentMethod: null,
      paidAt: null,
      payments: [],
    };
    const paymentRows: any[] = [];
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.save.mockImplementation(async (_entity: any, value: any) => {
      paymentRows.push({ paymentId: 1, ...value });
      return value;
    });
    transactionManager.update.mockImplementation(async (_entity, _id, values) => {
      Object.assign(invoice, values);
      throw new Error('simulated invoice update failure');
    });
    transactionDataSource.transaction.mockImplementation(async (callback: any) => {
      const invoiceSnapshot = { ...invoice };
      const paymentSnapshot = [...paymentRows];
      try {
        return await callback(transactionManager);
      } catch (error) {
        Object.assign(invoice, invoiceSnapshot);
        paymentRows.splice(0, paymentRows.length, ...paymentSnapshot);
        throw error;
      }
    });

    await expect(
      service.recordPayment(
        4,
        { amount: 5370, paymentMethod: PaymentMethod.CASH },
        managerUser,
      ),
    ).rejects.toThrow('simulated invoice update failure');

    expect(paymentRows).toHaveLength(0);
    expect(invoice.paymentStatus).toBe(PaymentStatus.UNPAID);
    expect(invoice.paymentMethod).toBeNull();
    expect(invoice.paidAt).toBeNull();
  });

  it('refuses to void an invoice with recorded payments or mark it paid early', async () => {
    transactionManager.findOne.mockResolvedValue({
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments: [{ amount: 500 }],
      appointment: { appointmentId: 11, appointmentItems: [] },
    });

    await expect(
      service.updateInvoice(5, { paymentStatus: PaymentStatus.VOIDED }, managerUser),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      service.updateInvoice(5, { paymentStatus: PaymentStatus.PAID }, managerUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserves purchased item totals when updating the service fee', async () => {
    const invoice = {
      invoiceId: 5,
      appointmentId: 11,
      laborCost: 2000,
      itemsCost: 300,
      additionalItemsCost: 1000,
      totalAmount: 3300,
      paymentStatus: PaymentStatus.UNPAID,
      payments: [],
      appointment: { appointmentId: 11, appointmentItems: [] },
    };
    transactionManager.findOne.mockResolvedValue(invoice);
    transactionManager.find.mockResolvedValue([
      { quantityUsed: 2, unitCostAtUse: 150 },
    ]);

    const result = await service.updateInvoice(5, { laborCost: 2500 }, managerUser);

    expect(result.totalAmount).toBe(3800);
  });

  it('blocks customers from viewing another customer’s invoice', async () => {
    invoiceRepository.findOne.mockResolvedValue({
      invoiceId: 5,
      appointment: { customerUserId: 999 },
      payments: [],
    });
    await expect(service.findOneInvoice(5, customer)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('combines invoice search and filters while keeping invoice number order and pagination', async () => {
    const queryBuilder: any = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    invoiceRepository.createQueryBuilder = jest.fn().mockReturnValue(queryBuilder);

    await service.findAllInvoices({
      page: 2,
      limit: 10,
      search: 'ABC-123',
      vehicle: 'ABC',
      paymentStatus: PaymentStatus.UNPAID,
      dateFrom: '2026-12-01',
      dateTo: '2026-12-03',
    }, managerUser);

    const predicates = queryBuilder.andWhere.mock.calls.map(([sql]) => sql);
    expect(predicates.some((sql: string) => sql.includes('invoice.invoiceId'))).toBe(true);
    expect(predicates.some((sql: string) => sql.includes('vehicle.plateNumber'))).toBe(true);
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('invoice.invoiceId', 'ASC');
    expect(queryBuilder.skip).toHaveBeenCalledWith(10);
    expect(queryBuilder.take).toHaveBeenCalledWith(10);
  });

  it('combines payment search, vehicle, status, and date filters and sorts transaction numbers', async () => {
    const queryBuilder: any = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    paymentRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    await service.findAllPayments({
      page: 1,
      limit: 20,
      search: '17',
      vehicle: 'ABC',
      paymentStatus: PaymentStatus.PAID,
      dateFrom: '2026-12-01',
      dateTo: '2026-12-03',
    }, managerUser);

    const predicates = queryBuilder.andWhere.mock.calls.map(([sql]) => sql);
    expect(predicates.some((sql: string) => sql.includes('payment.paymentId'))).toBe(true);
    expect(predicates.some((sql: string) => sql.includes('invoice.paymentStatus'))).toBe(true);
    expect(predicates.some((sql: string) => sql.includes('vehicle.plateNumber'))).toBe(true);
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('payment.paymentId', 'ASC');
  });
});
