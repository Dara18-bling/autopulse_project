import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AppointmentStatus, PaymentMethod, PaymentStatus, ServiceProgress, UserRole } from '../common/enums/autopulse.enums';
import { Appointment } from '../reservations/entities/appointment.entity';
import { Invoice } from './entities/invoice.entity';
import { Payment } from './entities/payment.entity';
import { BillingService } from './billing.service';

describe('BillingService', () => {
  let service: BillingService;
  let transactionManager: any;
  let invoiceRepository: any;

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
    transactionManager = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((_entity: any, value: any) => ({ ...value })),
      save: jest.fn(async (_entity: any, value: any) => ({ ...value })),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: getRepositoryToken(Invoice), useValue: invoiceRepository },
        { provide: getRepositoryToken(Payment), useValue: { find: jest.fn() } },
        { provide: getRepositoryToken(Appointment), useValue: { findOne: jest.fn() } },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn(async (callback: any) => callback(transactionManager)),
          },
        },
      ],
    }).compile();
    service = moduleRef.get(BillingService);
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

    const result = await service.createInvoice({ appointmentId: 11 });
    expect(result.laborCost).toBe(2000);
    expect(result.itemsCost).toBe(300);
    expect(result.totalAmount).toBe(2300);
    expect(result.paymentStatus).toBe(PaymentStatus.UNPAID);

    appt.invoice = { invoiceId: 5 };
    await expect(
      service.createInvoice({ appointmentId: 11 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to invoice an appointment that is not completed', async () => {
    transactionManager.findOne.mockResolvedValue(
      appointment({ status: AppointmentStatus.PENDING, serviceProgress: null }),
    );
    await expect(
      service.createInvoice({ appointmentId: 11 }),
    ).rejects.toBeInstanceOf(ConflictException);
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

  it('keeps a partially paid invoice partially paid and computes balances', async () => {
    const payments: Array<{ amount: number }> = [];
    transactionManager.findOne.mockResolvedValue({
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.UNPAID,
      payments,
    });
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) payments.push({ amount: value.amount });
      return value;
    });

    const result = await service.recordPayment(
      5,
      { amount: 500, paymentMethod: PaymentMethod.CASH },
      managerUser,
    );
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PARTIALLY_PAID);
    expect(result.invoice.amountPaid).toBe(500);
    expect(result.invoice.outstandingBalance).toBe(1800);
  });

  it('marks an invoice paid only when the balance reaches zero', async () => {
    const payments: Array<{ amount: number }> = [{ amount: 1800 }];
    transactionManager.findOne.mockResolvedValue({
      invoiceId: 5,
      totalAmount: 2300,
      paymentStatus: PaymentStatus.PARTIALLY_PAID,
      payments,
    });
    transactionManager.save.mockImplementation(async (entity: any, value: any) => {
      if (entity === Payment) payments.push({ amount: value.amount });
      return value;
    });

    const result = await service.recordPayment(
      5,
      { amount: 500, paymentMethod: PaymentMethod.BANK_TRANSFER },
      managerUser,
    );
    expect(result.invoice.paymentStatus).toBe(PaymentStatus.PAID);
    expect(result.invoice.amountPaid).toBe(2300);
    expect(result.invoice.outstandingBalance).toBe(0);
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
});
