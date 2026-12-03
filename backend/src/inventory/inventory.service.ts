import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, QueryRunner, Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { InventoryTransactionType, UserRole } from '../common/enums/autopulse.enums';
import { protectUserContacts } from '../common/utils/user-privacy';
import { Appointment } from '../reservations/entities/appointment.entity';
import { AppointmentItem } from '../vehicle-services/entities/appointment-item.entity';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import {
  QueryInventoryItemsDto,
  QueryInventoryTransactionsDto,
} from './dto/query-inventory.dto';
import { StockMovementDto } from './dto/stock-movement.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryTransaction } from './entities/inventory-transaction.entity';

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(InventoryItem)
    private readonly itemRepository: Repository<InventoryItem>,
    @InjectRepository(InventoryTransaction)
    private readonly transactionRepository: Repository<InventoryTransaction>,
    @InjectRepository(AppointmentItem)
    private readonly appointmentItemRepository: Repository<AppointmentItem>,
    private readonly dataSource: DataSource,
  ) {}

  private skuLockName(sku: string) {
    return `autopulse:inventory-sku:${sku}`;
  }

  private async withSkuLock<T>(sku: string, work: () => Promise<T>): Promise<T> {
    const runner: QueryRunner = this.dataSource.createQueryRunner();
    await runner.connect();
    let acquired = false;
    try {
      const rows = (await runner.query(
        'SELECT GET_LOCK(?, 10) AS acquired',
        [this.skuLockName(sku)],
      )) as Array<{ acquired: number }>;
      if (Number(rows[0]?.acquired) !== 1) {
        throw new ConflictException(
          `SKU "${sku}" is currently locked by another operation. Try again shortly.`,
        );
      }
      acquired = true;
      return await work();
    } finally {
      if (acquired) {
        await runner
          .query('SELECT RELEASE_LOCK(?)', [this.skuLockName(sku)])
          .catch(() => undefined);
      }
      await runner.release();
    }
  }

  async create(dto: CreateInventoryItemDto, currentUser: AuthenticatedUser) {
    const sku = dto.sku.trim().toUpperCase();
    const initialQty = Number(dto.quantityInStock ?? 0);
    const reorderLevel = Number(dto.reorderLevel ?? 0);
    const requestedHardLimit = Number(dto.hardLimit ?? 0);
    if (requestedHardLimit !== 0) {
      throw new BadRequestException(
        'No Stock is fixed at zero and cannot be changed.',
      );
    }
    const hardLimit = 0;

    return this.withSkuLock(sku, () =>
      this.dataSource.transaction(async (manager) => {
        const existing = await manager.findOne(InventoryItem, {
          where: { sku },
        });
        if (existing) {
          throw new ConflictException(`SKU "${sku}" already exists.`);
        }

        const item = manager.create(InventoryItem, {
          sku,
          itemName: dto.itemName.trim(),
          category: dto.category.trim(),
          description: dto.description?.trim() || null,
          quantityInStock: initialQty,
          unitOfMeasure: dto.unitOfMeasure.trim(),
          reorderLevel,
          hardLimit,
          unitCost: Number(dto.unitCost),
          supplierName: dto.supplierName?.trim() || null,
          isActive: dto.isActive ?? true,
        });

        const saved = await manager.save(InventoryItem, item);

        if (initialQty > 0) {
          const tx = manager.create(InventoryTransaction, {
            itemId: saved.itemId,
            transactionType: InventoryTransactionType.RESTOCKED,
            quantity: initialQty,
            transactionDate: new Date(),
            responsibleUserId: currentUser.userId,
            appointmentId: null,
            notes: 'Initial restock upon item creation.',
          });
          await manager.save(InventoryTransaction, tx);
        }

        return saved;
      }),
    );
  }

  async findAll(query: QueryInventoryItemsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.itemRepository.createQueryBuilder('item');

    if (!query.includeInactive) {
      qb.andWhere('item.isActive = :isActive', { isActive: true });
    }
    if (query.sku?.trim()) {
      qb.andWhere('item.sku LIKE :sku', {
        sku: `%${query.sku.trim().toUpperCase()}%`,
      });
    }
    if (query.category?.trim()) {
      qb.andWhere('item.category = :category', {
        category: query.category.trim(),
      });
    }
    if (query.lowStock) {
      qb.andWhere('item.quantityInStock <= item.reorderLevel');
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere(
        '(item.sku LIKE :term OR item.itemName LIKE :term OR item.category LIKE :term)',
        { term },
      );
    }

    qb.orderBy('item.itemId', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();
    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findLowStock() {
    return this.itemRepository
      .createQueryBuilder('item')
      .where('item.isActive = :isActive', { isActive: true })
      .andWhere('item.quantityInStock <= item.reorderLevel')
      .orderBy('item.quantityInStock', 'ASC')
      .getMany();
  }

  async findOne(itemId: number) {
    const item = await this.itemRepository.findOne({ where: { itemId } });
    if (!item) {
      throw new NotFoundException(`Inventory item #${itemId} not found.`);
    }
    return item;
  }

  async update(
    itemId: number,
    dto: UpdateInventoryItemDto,
    currentUser: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(InventoryItem, {
        where: { itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item) {
        throw new NotFoundException(`Inventory item #${itemId} not found.`);
      }

      const apply = async () => {
        if (dto.quantityInStock !== undefined) {
          const nextQuantity = Number(dto.quantityInStock);
          const delta = Number((nextQuantity - Number(item.quantityInStock)).toFixed(2));
          if (delta !== 0) {
            item.quantityInStock = nextQuantity;
            await manager.save(InventoryItem, item);
            await manager.save(
              InventoryTransaction,
              manager.create(InventoryTransaction, {
                itemId,
                transactionType: InventoryTransactionType.ADJUSTMENT,
                quantity: delta,
                transactionDate: new Date(),
                responsibleUserId: currentUser.userId,
                appointmentId: null,
                notes: 'Stock corrected while editing inventory item.',
              }),
            );
          }
        }
        if (dto.sku !== undefined) {
          const nextSku = dto.sku.trim().toUpperCase();
          if (nextSku !== item.sku) {
            const existing = await manager.findOne(InventoryItem, {
              where: { sku: nextSku },
            });
            if (existing) {
              throw new ConflictException(`SKU "${nextSku}" already exists.`);
            }
            item.sku = nextSku;
          }
        }

        if (dto.itemName !== undefined) item.itemName = dto.itemName.trim();
        if (dto.category !== undefined) item.category = dto.category.trim();
        if (dto.description !== undefined) {
          item.description = dto.description?.trim() || null;
        }
        if (dto.unitOfMeasure !== undefined) {
          item.unitOfMeasure = dto.unitOfMeasure.trim();
        }
        if (dto.reorderLevel !== undefined) {
          item.reorderLevel = Number(dto.reorderLevel);
        }
        if (dto.hardLimit !== undefined && Number(dto.hardLimit) !== 0) {
          throw new BadRequestException(
            'No Stock is fixed at zero and cannot be changed.',
          );
        }
        item.hardLimit = 0;
        if (dto.unitCost !== undefined) {
          item.unitCost = Number(dto.unitCost);
        }
        if (dto.supplierName !== undefined) {
          item.supplierName = dto.supplierName?.trim() || null;
        }
        if (dto.isActive !== undefined) {
          item.isActive = dto.isActive;
        }

        return manager.save(InventoryItem, item);
      };

      const nextSku = dto.sku?.trim().toUpperCase();
      if (nextSku && nextSku !== item.sku) {
        return this.withSkuLock(nextSku, apply);
      }
      return apply();
    });
  }

  async recordStockMovement(
    itemId: number,
    dto: StockMovementDto,
    currentUser: AuthenticatedUser,
  ) {
    if (
      dto.transactionType !== InventoryTransactionType.ADJUSTMENT &&
      dto.quantity <= 0
    ) {
      throw new BadRequestException(
        'Quantity must be a positive number for INCOMING, RESTOCKED, USAGE, and RETURN movements.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const item = await manager.findOne(InventoryItem, {
        where: { itemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item) {
        throw new NotFoundException(`Inventory item #${itemId} not found.`);
      }
      if (!item.isActive) {
        throw new ConflictException(
          `Inventory item "${item.itemName}" is inactive.`,
        );
      }

      if (dto.appointmentId !== undefined) {
        const appt = await manager.findOne(Appointment, {
          where: { appointmentId: dto.appointmentId },
        });
        if (!appt) {
          throw new NotFoundException(
            `Appointment #${dto.appointmentId} not found.`,
          );
        }
      }

      const currentStock = Number(item.quantityInStock);
      const qty = Number(dto.quantity);
      let nextStock = currentStock;

      if (
        dto.transactionType === InventoryTransactionType.INCOMING ||
        dto.transactionType === InventoryTransactionType.RESTOCKED ||
        dto.transactionType === InventoryTransactionType.RETURN
      ) {
        nextStock = currentStock + qty;
      } else if (dto.transactionType === InventoryTransactionType.USAGE) {
        if (currentStock < qty) {
          throw new ConflictException(
            `Insufficient stock for "${item.itemName}". Available: ${currentStock}, requested: ${qty}.`,
          );
        }
        nextStock = currentStock - qty;
      } else if (dto.transactionType === InventoryTransactionType.ADJUSTMENT) {
        nextStock = currentStock + qty;
        if (nextStock < 0) {
          throw new ConflictException(
            `Stock adjustment would result in negative inventory (${nextStock}).`,
          );
        }
      }

      item.quantityInStock = Number(nextStock.toFixed(2));
      const updatedItem = await manager.save(InventoryItem, item);

      const tx = manager.create(InventoryTransaction, {
        itemId: item.itemId,
        transactionType: dto.transactionType,
        quantity: qty,
        transactionDate: new Date(),
        responsibleUserId: currentUser.userId,
        appointmentId: dto.appointmentId ?? null,
        notes: dto.notes?.trim() || null,
      });
      const savedTx = await manager.save(InventoryTransaction, tx);

      return {
        item: updatedItem,
        transaction: savedTx,
      };
    });
  }

  async remove(itemId: number) {
    const item = await this.findOne(itemId);
    const txCount = await this.transactionRepository.count({
      where: { itemId },
    });
    const appItemCount = await this.appointmentItemRepository.count({
      where: { itemId },
    });

    if (txCount > 0 || appItemCount > 0) {
      item.isActive = false;
      const deactivated = await this.itemRepository.save(item);
      return {
        deleted: false,
        deactivated: true,
        message:
          'Inventory item was deactivated instead of deleted to preserve historical stock and service records.',
        item: deactivated,
      };
    }

    await this.itemRepository.remove(item);
    return {
      deleted: true,
      deactivated: false,
      message: `Inventory item #${itemId} deleted.`,
    };
  }

  async findTransactions(
    query: QueryInventoryTransactionsDto,
    currentUser: AuthenticatedUser,
  ) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.transactionRepository
      .createQueryBuilder('tx')
      .leftJoinAndSelect('tx.inventoryItem', 'inventoryItem')
      .leftJoinAndSelect('tx.responsibleUser', 'responsibleUser')
      .leftJoinAndSelect('tx.appointment', 'appointment');

    if (query.itemId) {
      qb.andWhere('tx.itemId = :itemId', { itemId: query.itemId });
    }
    if (query.transactionType) {
      qb.andWhere('tx.transactionType = :transactionType', {
        transactionType: query.transactionType,
      });
    }
    if (query.appointmentId) {
      qb.andWhere('tx.appointmentId = :appointmentId', {
        appointmentId: query.appointmentId,
      });
    }

    qb.orderBy(
      'tx.transactionId',
      currentUser.role === UserRole.WORKSHOP_MANAGER ? 'ASC' : 'DESC',
    )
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
