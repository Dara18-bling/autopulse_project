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
  let technicianQueryBuilder: any;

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
  const futureDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(Date.now() + 48 * 60 * 60_000));
    const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
    return `${part('year')}-${part('month')}-${part('day')}`;
  };
  const futureStart = () => new Date(`${futureDate()}T10:00:00+08:00`).toISOString();

  const makeQueryBuilder = (overlap: any = null, rawRows: any[] = []) => {
    const qb: any = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(overlap),
      getRawMany: jest.fn().mockResolvedValue(rawRows),
    };
    return qb;
  };

  const availableTechnician = {
    technicianId: 4,
    specialization: 'Engine',
    availabilityStatus: TechnicianAvailability.AVAILABLE,
    shiftStart: '08:00:00',
    shiftEnd: '17:00:00',
    user: { fullName: 'Tech' },
  };

  beforeEach(async () => {
    appointmentRepository = {
      createQueryBuilder: jest.fn(() => makeQueryBuilder()),
    };
    vehicleRepository = { findOne: jest.fn() };
    serviceTypeRepository = { findOne: jest.fn() };
    technicianRepository = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([availableTechnician]),
    };

    const apptManagerRepository = {
      createQueryBuilder: jest.fn(() => makeQueryBuilder()),
    };
    technicianQueryBuilder = {
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([availableTechnician]),
    };
    const technicianManagerRepository = {
      createQueryBuilder: jest.fn(() => technicianQueryBuilder),
    };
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
        if (entity === Technician) return availableTechnician;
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
      getRepository: jest.fn((entity: any) =>
        entity === Technician ? technicianManagerRepository : apptManagerRepository,
      ),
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
    const start = new Date(futureStart());
    const qb = makeQueryBuilder(null, [
      {
        appointmentId: 99,
        technicianId: 4,
        vehicleId: 55,
        scheduledStart: start,
        scheduledEnd: new Date(start.getTime() + 60 * 60_000),
      },
    ]);
    transactionManager
      .getRepository(Appointment)
      .createQueryBuilder.mockReturnValue(qb);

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
    expect(technicianQueryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
  });

  it('reports no availability when the requested technician is booked', async () => {
    serviceTypeRepository.findOne.mockResolvedValue({
      serviceTypeId: 8,
      estimatedDuration: 60,
      isActive: true,
    });
    technicianRepository.find.mockResolvedValue([availableTechnician]);
    const start = new Date(futureStart());
    appointmentRepository.createQueryBuilder.mockReturnValue(
      makeQueryBuilder(null, [
        {
          appointmentId: 99,
          technicianId: 4,
          vehicleId: 55,
          scheduledStart: start,
          scheduledEnd: new Date(start.getTime() + 60 * 60_000),
        },
      ]),
    );

    const result = await service.checkAvailability({
      serviceTypeId: 8,
      technicianId: 4,
      scheduledStart: futureStart(),
    } as any);
    expect(result.available).toBe(false);
    expect(result.technicians).toEqual([]);
  });

  it('uses service duration and technician capacity for privacy-safe day slots', async () => {
    const secondTechnician = {
      ...availableTechnician,
      technicianId: 5,
      shiftStart: '09:00:00',
      shiftEnd: '18:00:00',
    };
    serviceTypeRepository.findOne.mockResolvedValue({
      serviceTypeId: 8,
      estimatedDuration: 90,
      isActive: true,
    });
    technicianRepository.find.mockResolvedValue([
      availableTechnician,
      secondTechnician,
    ]);
    const busyStart = new Date(`${futureDate()}T11:00:00+08:00`);
    const busyEnd = new Date(busyStart.getTime() + 90 * 60_000);
    appointmentRepository.createQueryBuilder.mockReturnValue(
      makeQueryBuilder(null, [
        {
          appointmentId: 10,
          technicianId: 4,
          vehicleId: 20,
          scheduledStart: busyStart,
          scheduledEnd: busyEnd,
        },
        {
          appointmentId: 11,
          technicianId: 5,
          vehicleId: 21,
          scheduledStart: busyStart,
          scheduledEnd: busyEnd,
        },
      ]),
    );

    const slots = await service.getDaySlots(
      { date: futureDate(), serviceTypeId: 8 } as any,
      customer,
    );
    const openSlot = slots.find(
      (slot) =>
        slot.scheduledStart ===
        new Date(`${futureDate()}T08:00:00+08:00`).toISOString(),
    );
    const blockedSlot = slots.find(
      (slot) => slot.scheduledStart === busyStart.toISOString(),
    );

    expect(openSlot).toMatchObject({ available: true, reason: 'AVAILABLE' });
    expect(blockedSlot).toMatchObject({ available: false, reason: 'BOOKED' });
    expect(blockedSlot).not.toHaveProperty('customer');
    expect(blockedSlot?.scheduledEnd).toBe(busyEnd.toISOString());
  });
});
