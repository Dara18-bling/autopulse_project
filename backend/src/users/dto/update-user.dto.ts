import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AccountStatus, UserRole } from '../../common/enums/autopulse.enums';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  fullName?: string;

  @IsOptional()
  @IsEmail({}, { message: 'Provide a valid email address.' })
  @MaxLength(150)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string;

  @IsOptional()
  @IsEnum(UserRole, { message: 'Role must be CUSTOMER, TECHNICIAN, or WORKSHOP_MANAGER.' })
  role?: UserRole;

  @IsOptional()
  @IsEnum(AccountStatus, {
    message: 'Account status must be PENDING, ACTIVE, or DISABLED.',
  })
  accountStatus?: AccountStatus;

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  @MaxLength(100)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must include at least one uppercase letter, one lowercase letter, and one digit.',
  })
  password?: string;
}
