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

function strip(
  value: unknown,
  currentUserId: number,
  redactOtherUserContacts: boolean,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) =>
      strip(item, currentUserId, redactOtherUserContacts),
    );
  }
  if (!isRecord(value)) {
    return value;
  }

  const isOtherUser =
    redactOtherUserContacts &&
    isUserLike(value) &&
    value.userId !== currentUserId;
  const result: UnknownRecord = {};

  for (const [key, nested] of Object.entries(value)) {
    if (key === 'passwordHash') {
      continue;
    }
    if (
      isOtherUser &&
      (key === 'email' || key === 'phoneNumber')
    ) {
      continue;
    }
    result[key] = strip(nested, currentUserId, redactOtherUserContacts);
  }

  return result;
}

export function protectUserContacts<T>(
  value: T,
  currentUser: AuthenticatedUser,
): T {
  return strip(
    value,
    currentUser.userId,
    currentUser.role !== UserRole.WORKSHOP_MANAGER,
  ) as T;
}
