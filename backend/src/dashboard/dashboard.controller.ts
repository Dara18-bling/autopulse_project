import { Controller, Get, Query } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  getSummary(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Query('salesPeriod') salesPeriod?: string,
  ) {
    return this.dashboardService.getSummary(currentUser, salesPeriod);
  }
}
