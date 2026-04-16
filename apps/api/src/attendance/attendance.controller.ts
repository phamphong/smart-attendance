import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  UsePipes,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  checkInSchema,
  checkOutSchema,
  manualAttendanceSchema,
  UserRole,
} from '@smart-attendance/shared';
import type {
  CheckInInput,
  CheckOutInput,
  ManualAttendanceInput,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  branchId?: string;
}

@Controller('api/attendance')
export class AttendanceController {
  constructor(private readonly attendanceService: AttendanceService) {}

  @Post('check-in')
  @UsePipes(new ZodValidationPipe(checkInSchema))
  async checkIn(
    @CurrentUser() user: AuthUser,
    @Body() body: CheckInInput,
  ) {
    const data = await this.attendanceService.checkIn(user.id, body);
    return { data, meta: null, error: null };
  }

  @Post('check-out')
  @UsePipes(new ZodValidationPipe(checkOutSchema))
  async checkOut(
    @CurrentUser() user: AuthUser,
    @Body() body: CheckOutInput,
  ) {
    const data = await this.attendanceService.checkOut(user.id, body);
    return { data, meta: null, error: null };
  }

  @Post('manual')
  @UsePipes(new ZodValidationPipe(manualAttendanceSchema))
  async createManualRecord(
    @CurrentUser() user: AuthUser,
    @Body() body: ManualAttendanceInput,
  ) {
    const data = await this.attendanceService.createManualRecord(user.id, body);
    return { data, meta: null, error: null };
  }

  @Get('today')
  async getTodayRecord(@CurrentUser() user: AuthUser) {
    const data = await this.attendanceService.getTodayRecord(user.id);
    return { data, meta: null, error: null };
  }

  @Get('me')
  async getMyHistory(
    @CurrentUser() user: AuthUser,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    const limit = limitStr ? parseInt(limitStr, 10) : 20;
    const result = await this.attendanceService.getByUser(user.id, {
      startDate,
      endDate,
      cursor,
      limit,
    });
    return { data: result.records, meta: result.meta, error: null };
  }

  @Get('branch/:branchId')
  async getByBranch(
    @CurrentUser() user: AuthUser,
    @Param('branchId') branchId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    if (user.role === UserRole.MANAGER) {
      if (user.branchId !== branchId) {
        throw new ForbiddenException('Managers can only view their own branch attendance');
      }
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only managers or admins can view branch attendance');
    }

    const limit = limitStr ? parseInt(limitStr, 10) : 20;
    const result = await this.attendanceService.getByBranch(branchId, {
      startDate,
      endDate,
      cursor,
      limit,
    });
    return { data: result.records, meta: result.meta, error: null };
  }
}
