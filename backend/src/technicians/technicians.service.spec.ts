import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AccountStatus, UserRole } from '../common/enums/autopulse.enums';
import { Appointment } from '../reservations/entities/appointment.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { Technician } from './entities/technician.entity';
import { TechniciansService } from './technicians.service';

describe('TechniciansService', () => {
  let service: TechniciansService;
  let transactionManager: any;

  beforeEach(async () => {
    const managerAccount = {
      userId: 1,
      role: UserRole.WORKSHOP_MANAGER,
      accountStatus: AccountStatus.ACTIVE,
    };
    transactionManager = {
      findOne: jest.fn(async (entity: unknown) =>
        entity === UserAccount ? managerAccount : null,
      ),
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn((_entity: unknown, value: unknown) => value),
      save: jest.fn(async (_entity: unknown, value: unknown) => value),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        TechniciansService,
        { provide: getRepositoryToken(Technician), useValue: {} },
        { provide: getRepositoryToken(UserAccount), useValue: {} },
        { provide: getRepositoryToken(Appointment), useValue: {} },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn(async (callback: (manager: any) => unknown) =>
              callback(transactionManager),
            ),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(TechniciansService);
  });

  it('does not convert the last active manager into a technician', async () => {
    await expect(
      service.create({ userId: 1, specialization: 'Diagnostics' }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(transactionManager.count).toHaveBeenCalledWith(UserAccount, {
      where: {
        role: UserRole.WORKSHOP_MANAGER,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    expect(transactionManager.save).not.toHaveBeenCalled();
  });
});
