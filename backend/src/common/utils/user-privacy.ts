import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { UserRole } from '../enums/autopulse.enums';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function isUserLike(value: UnknownRecord): boolean {
  return (
    typeof value.userId === 'number' &&
    ('email' in value ||
      'phoneNumber' in value ||
      'passwordHash' in value ||
      'fullName' in value)
  );
}

function strip(value: unknown, currentUserId?: number): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => strip(item, currentUserId));
  }
  if (!isRecord(value)) {
    return value;
  }

  const isOtherUser = isUserLike(value) && value.userId !== currentUserId;
  const result: UnknownRecord = {};

  for (const [key, nested] of Object.entries(value)) {
    if (
      isOtherUser &&
      (key === 'email' || key === 'phoneNumber' || key === 'passwordHash')
    ) {
      continue;
    }
    result[key] = strip(nested, currentUserId);
  }

  return result;
}

export function protectUserContacts<T>(
  value: T,
  currentUser: AuthenticatedUser,
): T {
  if (currentUser.role === UserRole.WORKSHOP_MANAGER) {
    return value;
  }
  return strip(value, currentUser.userId) as T;
}
