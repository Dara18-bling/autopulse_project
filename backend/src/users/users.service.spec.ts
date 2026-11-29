import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AccountStatus, UserRole } from '../common/enums/autopulse.enums';
import { UserAccount } from './entities/user-account.entity';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;
  let repository: any;

  const manager: AuthenticatedUser = {
    userId: 1,
    email: 'manager@example.com',
    fullName: 'Manager',
    role: UserRole.WORKSHOP_MANAGER,
  };
  const customer: AuthenticatedUser = {
    userId: 2,
    email: 'customer@example.com',
    fullName: 'Customer',
    role: UserRole.CUSTOMER,
  };

  beforeEach(async () => {
    repository = {
      findOne: jest.fn(),
      count: jest.fn(),
      create: jest.fn((value) => ({ ...value })),
      save: jest.fn(async (value) => ({ userId: 9, ...value })),
      remove: jest.fn(),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(UserAccount), useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(UsersService);
  });

  it('prevents customers from viewing another account', async () => {
    await expect(service.findOne(1, customer)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.findOne).not.toHaveBeenCalled();
  });

  it('prevents users from changing their own role or status', async () => {
    await expect(
      service.update(1, { role: UserRole.CUSTOMER }, manager),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.update(2, { accountStatus: AccountStatus.DISABLED }, customer),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('prevents users from changing their own status through updateStatus', async () => {
    await expect(
      service.updateStatus(1, { accountStatus: AccountStatus.DISABLED }, manager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps at least one active workshop manager', async () => {
    repository.findOne.mockResolvedValue({
      userId: 1,
      role: UserRole.WORKSHOP_MANAGER,
      accountStatus: AccountStatus.ACTIVE,
    });
    repository.count.mockResolvedValue(1);

    await expect(
      service.updateStatus(1, { accountStatus: AccountStatus.DISABLED }, {
        ...manager,
        userId: 99,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('normalizes email and hashes the password when creating a user', async () => {
    repository.findOne.mockResolvedValue(null);
    const result = await service.create({
      fullName: ' New Tech ',
      email: ' Tech@Example.com ',
      password: 'Password123!',
      role: UserRole.TECHNICIAN,
    });

    const saved = repository.save.mock.calls[0][0];
    expect(saved.email).toBe('tech@example.com');
    expect(saved.passwordHash).not.toBe('Password123!');
    await expect(bcrypt.compare('Password123!', saved.passwordHash)).resolves.toBe(
      true,
    );
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('does not return password hashes from findOne', async () => {
    repository.findOne.mockResolvedValue({
      userId: 2,
      email: customer.email,
      fullName: 'Customer',
      passwordHash: 'hashed-value',
      role: UserRole.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    });

    const result = await service.findOne(2, customer);
    expect(result).not.toHaveProperty('passwordHash');
  });
});
