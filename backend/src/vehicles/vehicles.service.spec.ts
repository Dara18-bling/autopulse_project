import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { UserRole } from '../common/enums/autopulse.enums';
import { Appointment } from '../reservations/entities/appointment.entity';
import { UserAccount } from '../users/entities/user-account.entity';
import { Vehicle } from './entities/vehicle.entity';
import { VehiclesService } from './vehicles.service';

describe('VehiclesService', () => {
  let service: VehiclesService;
  let vehicleRepository: any;
  let appointmentRepository: any;
  let userRepository: any;

  const customer: AuthenticatedUser = {
    userId: 2,
    email: 'owner@example.com',
    fullName: 'Owner',
    role: UserRole.CUSTOMER,
  };
  const technician: AuthenticatedUser = {
    userId: 3,
    email: 'tech@example.com',
    fullName: 'Tech',
    role: UserRole.TECHNICIAN,
    technicianId: 4,
  };

  const vehicle = (vehicleId: number, ownerUserId: number) => ({
    vehicleId,
    ownerUserId,
    plateNumber: `PLATE${vehicleId}`,
    make: 'Toyota',
    model: 'Vios',
    year: 2022,
    currentMileage: 10000,
    owner: {
      userId: ownerUserId,
      fullName: 'Owner',
      email: 'owner@example.com',
      phoneNumber: '09171234567',
      passwordHash: 'hashed-value',
    },
  });

  beforeEach(async () => {
    vehicleRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((value) => ({ ...value })),
      save: jest.fn(async (value) => value),
      createQueryBuilder: jest.fn(),
    };
    appointmentRepository = {
      find: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    userRepository = { findOne: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        VehiclesService,
        { provide: getRepositoryToken(Vehicle), useValue: vehicleRepository },
        { provide: getRepositoryToken(UserAccount), useValue: userRepository },
        { provide: getRepositoryToken(Appointment), useValue: appointmentRepository },
      ],
    }).compile();
    service = moduleRef.get(VehiclesService);
  });

  it('rejects a customer accessing a vehicle owned by another customer', async () => {
    vehicleRepository.findOne.mockResolvedValue(vehicle(5, 999));
    await expect(service.findOne(5, customer)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('limits technicians to vehicles assigned to them and redacts owner contacts', async () => {
    appointmentRepository.find.mockResolvedValue([{ vehicleId: 5 }]);
    vehicleRepository.findOne.mockImplementation(
      async ({ where }: any) => vehicle(where.vehicleId, 2),
    );

    const result = await service.findOne(5, technician);
    expect(result.owner.email).toBeUndefined();
    expect(result.owner.phoneNumber).toBeUndefined();
    expect(result.owner.passwordHash).toBeUndefined();

    await expect(service.findOne(6, technician)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('prevents customers from transferring vehicle ownership', async () => {
    vehicleRepository.findOne.mockResolvedValue(vehicle(5, 2));
    await expect(
      service.update(5, { ownerUserId: 999 }, customer),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('requires managers to select an existing customer as vehicle owner', async () => {
    const managerUser: AuthenticatedUser = {
      userId: 1,
      email: 'manager@example.com',
      fullName: 'Manager',
      role: UserRole.WORKSHOP_MANAGER,
    };

    await expect(
      service.create(
        {
          plateNumber: 'ABC123',
          make: 'Toyota',
          model: 'Vios',
          year: 2022,
        },
        managerUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    userRepository.findOne.mockResolvedValue({
      userId: 4,
      role: UserRole.TECHNICIAN,
    });
    await expect(
      service.create(
        {
          ownerUserId: 4,
          plateNumber: 'ABC123',
          make: 'Toyota',
          model: 'Vios',
          year: 2022,
        },
        managerUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(vehicleRepository.save).not.toHaveBeenCalled();
  });

  it('prevents customers from decreasing mileage below the recorded odometer', async () => {
    vehicleRepository.findOne.mockResolvedValue(vehicle(5, 2));
    appointmentRepository.createQueryBuilder.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ maxOdometer: '12000' }),
    });

    await expect(
      service.update(5, { currentMileage: 9000 }, customer),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows managers to correct mileage but not below the odometer record', async () => {
    const managerUser: AuthenticatedUser = {
      userId: 1,
      email: 'manager@example.com',
      fullName: 'Manager',
      role: UserRole.WORKSHOP_MANAGER,
    };
    vehicleRepository.findOne.mockResolvedValue(vehicle(5, 2));
    appointmentRepository.createQueryBuilder.mockReturnValue({
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ maxOdometer: '12000' }),
    });

    await expect(
      service.update(5, { currentMileage: 11000 }, managerUser),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(vehicleRepository.save).not.toHaveBeenCalled();
  });
});
