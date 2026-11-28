import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '../enums/autopulse.enums';

export interface AuthenticatedUser {
  userId: number;
  email: string;
  fullName: string;
  role: UserRole;
  technicianId?: number | null;
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;
    if (!user) {
      return undefined;
    }
    return data ? user[data] : user;
  },
);
