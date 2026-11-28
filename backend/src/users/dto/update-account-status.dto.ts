import { IsEnum } from 'class-validator';
import { AccountStatus } from '../../common/enums/autopulse.enums';

export class UpdateAccountStatusDto {
  @IsEnum(AccountStatus, {
    message: 'Account status must be PENDING, ACTIVE, or DISABLED.',
  })
  accountStatus: AccountStatus;
}
