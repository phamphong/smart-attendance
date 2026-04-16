import {
  Body,
  Controller,
  Get,
  Post,
  UsePipes,
} from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  checkInSchema,
  checkOutSchema,
  manualAttendanceSchema,
} from '@smart-attendance/shared';
import type {
  CheckInInput,
  CheckOutInput,
  ManualAttendanceInput,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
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
}
