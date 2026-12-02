import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { UserRole } from '../enums/autopulse.enums';
import { protectUserContacts } from './user-privacy';

const customer: AuthenticatedUser = {
  userId: 1,
  email: 'customer@example.com',
  fullName: 'Customer',
  role: UserRole.CUSTOMER,
};

const manager: AuthenticatedUser = {
  userId: 3,
  email: 'manager@example.com',
  fullName: 'Manager',
  role: UserRole.WORKSHOP_MANAGER,
};

describe('protectUserContacts', () => {
  const resultWithUsers = () => ({
    owner: {
      userId: 1,
      fullName: 'Customer',
      email: 'customer@example.com',
      phoneNumber: '09170000001',
      passwordHash: 'never-return-this',
    },
    technician: {
      userId: 2,
      fullName: 'Technician',
      email: 'tech@example.com',
      phoneNumber: '09170000002',
      passwordHash: 'never-return-this-either',
    },
  });

  it('preserves the current customer contacts and redacts other users and all hashes', () => {
    const result = protectUserContacts(resultWithUsers(), customer);

    expect(result.owner.email).toBe('customer@example.com');
    expect(result.owner.phoneNumber).toBe('09170000001');
    expect(result.owner).not.toHaveProperty('passwordHash');
    expect(result.technician.email).toBeUndefined();
    expect(result.technician.phoneNumber).toBeUndefined();
    expect(result.technician).not.toHaveProperty('passwordHash');
  });

  it('preserves manager contact visibility but always removes password hashes', () => {
    const result = protectUserContacts(resultWithUsers(), manager);

    expect(result.owner.email).toBe('customer@example.com');
    expect(result.technician.phoneNumber).toBe('09170000002');
    expect(result.owner).not.toHaveProperty('passwordHash');
    expect(result.technician).not.toHaveProperty('passwordHash');
  });
});
