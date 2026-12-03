import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { InventoryTransactionType, UserRole } from '../common/enums/autopulse.enums';
import { Appointment } from '../reservations/entities/appointment.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryTransaction } from './entities/inventory-transaction.entity';
import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let transactionManager: any;
  let dataSource: any;

  const currentUser: AuthenticatedUser = {
    userId: 1,
    email: 'manager@example.com',
    fullName: 'Manager',
    role: UserRole.WORKSHOP_MANAGER,
  };

  beforeEach(async () => {
    transactionManager = {
      findOne: jest.fn(async (entity: any) => {
        if (entity === InventoryItem) {
          return {
            itemId: 3,
            sku: 'OIL-001',
            itemName: 'Engine oil',
            quantityInStock: 5,
            isActive: true,
          };
        }
        if (entity === Appointment) {
          return { appointmentId: 11 };
        }
        return null;
      }),
      create: jest.fn((_entity: any, value: any) => ({ ...value })),
      save: jest.fn(async (_entity: any, value: any) => ({ ...value })),
    };
    dataSource = {
      transaction: jest.fn(async (callback: any) => callback(transactionManager)),
      createQueryRunner: jest.fn(() => ({
        connect: jest.fn().mockResolvedValue(undefined),
        query: jest.fn(async (sql: string) =>
          sql.includes('GET_LOCK') ? [{ acquired: 1 }] : [{}],
        ),
        release: jest.fn().mockResolvedValue(undefined),
      })),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        InventoryService,
        { provide: getRepositoryToken(InventoryItem), useValue: { count: jest.fn() } },
        { provide: getRepositoryToken(InventoryTransaction), useValue: { count: jest.fn() } },
        { provide: getRepositoryToken(AppointmentItem), useValue: { count: jest.fn() } },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = moduleRef.get(InventoryService);
  });

  it('rejects stock usage greater than available quantity', async () => {
    await expect(
      service.recordStockMovement(
        3,
        { transactionType: InventoryTransactionType.USAGE, quantity: 10 },
        currentUser,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transactionManager.save).not.toHaveBeenCalled();
  });

  it('rejects non-positive quantities for incoming and usage movements', async () => {
    await expect(
      service.recordStockMovement(
        3,
        { transactionType: InventoryTransactionType.INCOMING, quantity: 0 },
        currentUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('rejects adjustments that would make stock negative', async () => {
    await expect(
      service.recordStockMovement(
        3,
        { transactionType: InventoryTransactionType.ADJUSTMENT, quantity: -10 },
        currentUser,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('updates stock and records the matching transaction together', async () => {
    const result = await service.recordStockMovement(
      3,
      {
        transactionType: InventoryTransactionType.USAGE,
        quantity: 2,
        appointmentId: 11,
        notes: 'Used for oil change',
      },
      currentUser,
    );

    expect(result.item.quantityInStock).toBe(3);
    expect(result.transaction).toMatchObject({
      itemId: 3,
      transactionType: InventoryTransactionType.USAGE,
      quantity: 2,
      appointmentId: 11,
      responsibleUserId: 1,
    });
    expect(transactionManager.save).toHaveBeenCalledTimes(2);
  });

  it('creates a restocked transaction for initial stock', async () => {
    transactionManager.findOne.mockResolvedValue(null);
    await service.create(
      {
        sku: 'filter-001',
        itemName: 'Oil filter',
        category: 'Filters',
        unitOfMeasure: 'pcs',
        unitCost: 150,
        quantityInStock: 20,
      },
      currentUser,
    );

    expect(transactionManager.create.mock.calls[1][1]).toMatchObject({
      transactionType: InventoryTransactionType.RESTOCKED,
      quantity: 20,
      responsibleUserId: 1,
    });
  });

  it('rejects duplicate SKUs', async () => {
    transactionManager.findOne.mockResolvedValue({ itemId: 9, sku: 'FILTER-001' });
    await expect(
      service.create(
        {
          sku: 'filter-001',
          itemName: 'Oil filter',
          category: 'Filters',
          unitOfMeasure: 'pcs',
          unitCost: 150,
        },
        currentUser,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
