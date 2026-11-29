import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { AccountStatus, UserRole } from '../common/enums/autopulse.enums';
import { UserAccount } from '../users/entities/user-account.entity';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let repository: any;
  let jwtService: any;

  const password = 'Password123!';

  beforeEach(async () => {
    repository = {
      findOne: jest.fn(),
      create: jest.fn((value) => ({ ...value })),
      save: jest.fn(async (value) => ({ userId: 7, ...value })),
      createQueryBuilder: jest.fn(),
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(UserAccount), useValue: repository },
        { provide: JwtService, useValue: jwtService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue('1d') },
        },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  const queryBuilderReturning = (user: any) => {
    const qb: any = {
      addSelect: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(user),
    };
    repository.createQueryBuilder.mockReturnValue(qb);
    return qb;
  };

  it('hashes the password and never returns the hash on registration', async () => {
    repository.findOne.mockResolvedValue(null);

    const result = await service.register({
      fullName: ' Test Customer ',
      email: ' Test.User@Example.com ',
      password,
      phoneNumber: ' 09171234567 ',
    });

    const saved = repository.save.mock.calls[0][0];
    expect(saved.email).toBe('test.user@example.com');
    expect(saved.passwordHash).not.toBe(password);
    await expect(bcrypt.compare(password, saved.passwordHash)).resolves.toBe(true);
    expect(saved.role).toBe(UserRole.CUSTOMER);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 7,
      email: 'test.user@example.com',
      role: UserRole.CUSTOMER,
    });
  });

  it('rejects duplicate email registration', async () => {
    repository.findOne.mockResolvedValue({ userId: 1, email: 'taken@example.com' });
    await expect(
      service.register({ fullName: 'User', email: 'taken@example.com', password }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('logs in with a valid password and rejects a wrong password', async () => {
    const passwordHash = await bcrypt.hash(password, 10);
    queryBuilderReturning({
      userId: 3,
      email: 'user@example.com',
      fullName: 'User',
      passwordHash,
      role: UserRole.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    });

    const result = await service.login({ email: ' USER@example.com ', password });
    expect(result.accessToken).toBe('signed.jwt.token');
    expect(result.user).not.toHaveProperty('passwordHash');

    await expect(
      service.login({ email: 'user@example.com', password: 'WrongPassword1!' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('blocks login for disabled accounts even with a correct password', async () => {
    const passwordHash = await bcrypt.hash(password, 10);
    queryBuilderReturning({
      userId: 3,
      email: 'user@example.com',
      fullName: 'User',
      passwordHash,
      role: UserRole.CUSTOMER,
      accountStatus: AccountStatus.DISABLED,
    });

    await expect(
      service.login({ email: 'user@example.com', password }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires the current password before setting a new one', async () => {
    const passwordHash = await bcrypt.hash(password, 10);
    queryBuilderReturning({
      userId: 3,
      email: 'user@example.com',
      fullName: 'User',
      passwordHash,
      role: UserRole.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    });

    await expect(
      service.updateProfile(3, { newPassword: 'NewPassword1!' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
