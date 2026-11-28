import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AccountStatus, UserRole } from '../common/enums/autopulse.enums';
import { CreateUserDto } from './dto/create-user.dto';
import { QueryUsersDto } from './dto/query-users.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserAccount } from './entities/user-account.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,
  ) {}

  private sanitizeUser(user: UserAccount) {
    const { passwordHash: _removed, ...rest } = user as UserAccount & {
      passwordHash?: string;
    };
    return rest;
  }

  private async assertActiveManagerRemains(
    target: UserAccount,
    nextRole: UserRole = target.role,
    nextStatus: AccountStatus = target.accountStatus,
  ) {
    const losesManagerPrivileges =
      target.role === UserRole.WORKSHOP_MANAGER &&
      (nextRole !== UserRole.WORKSHOP_MANAGER ||
        nextStatus !== AccountStatus.ACTIVE);
    if (!losesManagerPrivileges) {
      return;
    }

    const activeManagers = await this.userRepository.count({
      where: {
        role: UserRole.WORKSHOP_MANAGER,
        accountStatus: AccountStatus.ACTIVE,
      },
    });
    const targetIsActiveManager =
      target.role === UserRole.WORKSHOP_MANAGER &&
      target.accountStatus === AccountStatus.ACTIVE;

    if (activeManagers - (targetIsActiveManager ? 1 : 0) < 1) {
      throw new ConflictException(
        'At least one active workshop manager must remain.',
      );
    }
  }

  async create(dto: CreateUserDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.userRepository.findOne({
      where: { email: normalizedEmail },
    });
    if (existing) {
      throw new ConflictException('Email already exists. Use a different email address.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = this.userRepository.create({
      fullName: dto.fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      phoneNumber: dto.phoneNumber?.trim() || null,
      role: dto.role,
      accountStatus: dto.accountStatus ?? AccountStatus.ACTIVE,
    });

    const saved = await this.userRepository.save(user);
    return this.sanitizeUser(saved);
  }

  async findAll(query: QueryUsersDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.technicianProfile', 'technicianProfile');

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }
    if (query.accountStatus) {
      qb.andWhere('user.accountStatus = :accountStatus', {
        accountStatus: query.accountStatus,
      });
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      qb.andWhere('(user.fullName LIKE :term OR user.email LIKE :term)', {
        term,
      });
    }

    qb.orderBy('user.userId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return {
      data: items.map((u) => this.sanitizeUser(u)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(userId: number, currentUser: AuthenticatedUser) {
    if (
      currentUser.role !== UserRole.WORKSHOP_MANAGER &&
      currentUser.userId !== userId
    ) {
      throw new ForbiddenException('You can only view your own account details.');
    }

    const user = await this.userRepository.findOne({
      where: { userId },
      relations: ['technicianProfile'],
    });
    if (!user) {
      throw new NotFoundException(`Account #${userId} not found.`);
    }
    return this.sanitizeUser(user);
  }

  async update(userId: number, dto: UpdateUserDto, currentUser: AuthenticatedUser) {
    const isManager = currentUser.role === UserRole.WORKSHOP_MANAGER;
    if (!isManager && currentUser.userId !== userId) {
      throw new ForbiddenException('You can only update your own account.');
    }

    if (
      currentUser.userId === userId &&
      (dto.role !== undefined || dto.accountStatus !== undefined)
    ) {
      throw new ForbiddenException(
        'You cannot change your own role or account status.',
      );
    }

    if (!isManager && (dto.role !== undefined || dto.accountStatus !== undefined)) {
      throw new ForbiddenException(
        'Only a Workshop Manager may change user roles or account status.',
      );
    }

    const user = await this.userRepository.findOne({ where: { userId } });
    if (!user) {
      throw new NotFoundException(`Account #${userId} not found.`);
    }

    if (dto.role !== undefined || dto.accountStatus !== undefined) {
      await this.assertActiveManagerRemains(
        user,
        dto.role ?? user.role,
        dto.accountStatus ?? user.accountStatus,
      );
    }

    if (dto.email !== undefined) {
      const normalizedEmail = dto.email.trim().toLowerCase();
      if (normalizedEmail !== user.email) {
        const existing = await this.userRepository.findOne({
          where: { email: normalizedEmail },
        });
        if (existing) {
          throw new ConflictException('Email already exists.');
        }
        user.email = normalizedEmail;
      }
    }

    if (dto.fullName !== undefined) {
      user.fullName = dto.fullName.trim();
    }
    if (dto.phoneNumber !== undefined) {
      user.phoneNumber = dto.phoneNumber.trim() || null;
    }
    if (isManager && dto.role !== undefined) {
      user.role = dto.role;
    }
    if (isManager && dto.accountStatus !== undefined) {
      user.accountStatus = dto.accountStatus;
    }
    if (dto.password !== undefined) {
      user.passwordHash = await bcrypt.hash(dto.password, 10);
    }

    const saved = await this.userRepository.save(user);
    return this.sanitizeUser(saved);
  }

  async updateStatus(
    userId: number,
    dto: UpdateAccountStatusDto,
    currentUser: AuthenticatedUser,
  ) {
    if (currentUser.userId === userId) {
      throw new BadRequestException(
        'You cannot change your own account status.',
      );
    }

    const user = await this.userRepository.findOne({ where: { userId } });
    if (!user) {
      throw new NotFoundException(`Account #${userId} not found.`);
    }

    await this.assertActiveManagerRemains(
      user,
      user.role,
      dto.accountStatus,
    );

    user.accountStatus = dto.accountStatus;
    const saved = await this.userRepository.save(user);
    return this.sanitizeUser(saved);
  }

  async remove(userId: number, currentUser: AuthenticatedUser) {
    if (currentUser.userId === userId) {
      throw new BadRequestException('You cannot delete your own account.');
    }

    const user = await this.userRepository.findOne({ where: { userId } });
    if (!user) {
      throw new NotFoundException(`Account #${userId} not found.`);
    }

    await this.assertActiveManagerRemains(user);
    await this.userRepository.remove(user);
  }
}
