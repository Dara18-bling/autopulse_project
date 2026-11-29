import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AuthenticatedUser } from '../common/decorators/current-user.decorator';
import { AppointmentStatus, TechnicianAvailability, UserRole } from '../common/enums/autopulse.enums';
import { ServiceType } from '../service-types/entities/service-type.entity';
import { Technician } from '../technicians/entities/technician.entity';
import { Vehicle } from '../vehicles/entities/vehicle.entity';
import { Appointment } from './entities/appointment.entity';
import { ReservationsService } from './reservations.service';

describe('ReservationsService', () => {
  let service: ReservationsService;
  let appointmentRepository: any;
  let vehicleRepository: any;
  let serviceTypeRepository: any;
  let technicianRepository: any;
  let transactionManager: any;

  const customer: AuthenticatedUser = {
    userId: 2,
    email: 'owner@example.com',
    fullName: 'Owner',
    role: UserRole.CUSTOMER,
  };
  const managerUser: AuthenticatedUser = {
    userId: 1,
    email: 'manager@example.com',
    fullName: 'Manager',
    role: UserRole.WORKSHOP_MANAGER,
  };
  const futureStart = () => new Date(Date.now() + 3_600_000).toISOString();

  const makeQueryBuilder = (overlap: any = null) => {
    const qb: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(overlap),
      getRawMany: jest.fn().mockResolvedValue([]),
    };
    return qb;
  };

  beforeEach(async () => {
    appointmentRepository = {
      createQueryBuilder: jest.fn(() => makeQueryBuilder()),
    };
    vehicleRepository = { findOne: jest.fn() };
    serviceTypeRepository = { findOne: jest.fn() };
    technicianRepository = { findOne: jest.fn(), find: jest.fn() };

    const apptManagerRepository = { createQueryBuilder: jest.fn(() => makeQueryBuilder()) };
    transactionManager = {
      findOne: jest.fn(async (entity: any) => {
        if (entity === Vehicle) {
          return {
            vehicleId: 5,
            ownerUserId: 2,
            plateNumber: 'ABC123',
            make: 'Toyota',
            model: 'Vios',
            year: 2022,
            currentMileage: 10000,
          };
        }
        if (entity === ServiceType) {
          return {
            serviceTypeId: 8,
            serviceName: 'Oil Change',
            estimatedDuration: 60,
            basePrice: 1000,
            isActive: true,
          };
        }
        if (entity === Technician) {
          return {
            technicianId: 4,
            specialization: 'Engine',
            availabilityStatus: TechnicianAvailability.AVAILABLE,
            shiftStart: null,
            shiftEnd: null,
            user: { fullName: 'Tech' },
          };
        }
        return {
          appointmentId: 11,
          status: AppointmentStatus.PENDING,
          customer: {
            userId: 2,
            fullName: 'Owner',
            email: 'owner@example.com',
            phoneNumber: '09170000002',
          },
          technician: {
            technicianId: 4,
            user: {
              userId: 3,
              fullName: 'Tech',
              email: 'tech@example.com',
              phoneNumber: '09170000003',
            },
          },
        };
      }),
      getRepository: jest.fn(() => apptManagerRepository),
      create: jest.fn((_entity: any, value: any) => ({ ...value })),
      save: jest.fn(async (_entity: any, value: any) => ({
        appointmentId: 11,
        ...value,
      })),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ReservationsService,
        { provide: getRepositoryToken(Appointment), useValue: appointmentRepository },
        { provide: getRepositoryToken(Vehicle), useValue: vehicleRepository },
        { provide: getRepositoryToken(ServiceType), useValue: serviceTypeRepository },
        { provide: getRepositoryToken(Technician), useValue: technicianRepository },
        {
          provide: DataSource,
          useValue: { transaction: jest.fn(async (callback: any) => callback(transactionManager)) },
        },
      ],
    }).compile();
    service = moduleRef.get(ReservationsService);
  });

  const dto = (overrides: Record<string, unknown> = {}) => ({
    vehicleId: 5,
    serviceTypeId: 8,
    scheduledStart: futureStart(),
    ...overrides,
  });

  it('rejects a customer booking someone else’s vehicle', async () => {
    transactionManager.findOne.mockImplementation(async (entity: any) =>
      entity === Vehicle ? { vehicleId: 5, ownerUserId: 999 } : {},
    );
    await expect(service.create(dto(), customer)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects overlapping vehicle appointments', async () => {
    transactionManager.getRepository().createQueryBuilder.mockReturnValue(
      makeQueryBuilder({ appointmentId: 99 }),
    );
    await expect(service.create(dto(), customer)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('rejects customers assigning technicians directly', async () => {
    await expect(
      service.create(dto({ technicianId: 4 }), customer),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an overlapping technician booking for manager assignment', async () => {
    const qb = makeQueryBuilder();
    qb.getOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ appointmentId: 99 });
    transactionManager.getRepository().createQueryBuilder.mockReturnValue(qb);

    await expect(
      service.create(dto({ technicianId: 4 }), managerUser),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('computes end time, keeps status pending and redacts other users’ contacts', async () => {
    const start = futureStart();
    const result = await service.create(dto({ scheduledStart: start }), customer);
    const created = transactionManager.create.mock.calls[0][1];

    expect(new Date(created.scheduledEnd).toISOString()).toBe(
      new Date(new Date(start).getTime() + 60 * 60_000).toISOString(),
    );
    expect(created.status).toBe(AppointmentStatus.PENDING);
    expect(result.customer.email).toBe('owner@example.com');
    expect(result.technician).not.toBeNull();
    expect(result.technician!.user!.email).toBeUndefined();
    expect(result.technician!.user!.phoneNumber).toBeUndefined();
  });

  it('reports no availability when the requested technician is booked', async () => {
    serviceTypeRepository.findOne.mockResolvedValue({
      serviceTypeId: 8,
      estimatedDuration: 60,
      isActive: true,
    });
    technicianRepository.findOne.mockResolvedValue({
      technicianId: 4,
      specialization: 'Engine',
      availabilityStatus: TechnicianAvailability.AVAILABLE,
      shiftStart: null,
      shiftEnd: null,
      user: { fullName: 'Tech' },
    });
    appointmentRepository.createQueryBuilder.mockReturnValue(
      makeQueryBuilder({ appointmentId: 99 }),
    );

    const result = await service.checkAvailability({
      serviceTypeId: 8,
      technicianId: 4,
      scheduledStart: futureStart(),
    } as any);
    expect(result.available).toBe(false);
    expect(result.technicians).toEqual([]);
  });
});
