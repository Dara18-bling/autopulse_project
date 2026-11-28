import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AccountStatus, UserRole } from '../../common/enums/autopulse.enums';

export class CreateUserDto {
  @IsString()
  @IsNotEmpty({ message: 'Full name is required.' })
  @MaxLength(100)
  fullName: string;

  @IsEmail({}, { message: 'Provide a valid email address.' })
  @IsNotEmpty({ message: 'Email is required.' })
  @MaxLength(150)
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  @MaxLength(100)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message:
      'Password must include at least one uppercase letter, one lowercase letter, and one digit.',
  })
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phoneNumber?: string;

  @IsEnum(UserRole, { message: 'Role must be CUSTOMER, TECHNICIAN, or WORKSHOP_MANAGER.' })
  role: UserRole;

  @IsOptional()
  @IsEnum(AccountStatus, {
    message: 'Account status must be PENDING, ACTIVE, or DISABLED.',
  })
  accountStatus?: AccountStatus;
}
