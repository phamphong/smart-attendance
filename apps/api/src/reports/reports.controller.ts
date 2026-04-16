import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UsePipes,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import { ReportScheduleService } from './report-schedule.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  generateReportSchema,
  createReportScheduleSchema,
  updateReportScheduleSchema,
  UserRole,
} from '@smart-attendance/shared';
import type {
  GenerateReportInput,
  CreateReportScheduleInput,
  UpdateReportScheduleInput,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  branchId?: string;
}

// ─── Reports Controller ───────────────────────────────────────────────────────

@Controller('api/reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly reportScheduleService: ReportScheduleService,
  ) {}

  @Post('generate')
  @UsePipes(new ZodValidationPipe(generateReportSchema))
  async generateReport(
    @CurrentUser() user: AuthUser,
    @Body() body: GenerateReportInput,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can generate reports');
    }

    const data = await this.reportsService.generateReport({
      startDate: body.startDate,
      endDate: body.endDate,
      branchId: body.branchId,
      format: body.format,
    });

    return { data, meta: null, error: null };
  }

  @Get('history')
  async getHistory(
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can view report history');
    }

    const limit = limitStr ? parseInt(limitStr, 10) : 20;
    const result = await this.reportsService.getHistory({ cursor, limit });

    return { data: result.data, meta: result.meta, error: null };
  }

  @Get('history/:id')
  async getHistoryById(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can view report history');
    }

    const record = await this.reportsService.getHistoryById(id);
    if (!record) {
      throw new NotFoundException(`Report history with id "${id}" not found`);
    }

    return { data: record, meta: null, error: null };
  }
}

// ─── Report Schedules Controller ──────────────────────────────────────────────

@Controller('api/report-schedules')
export class ReportSchedulesController {
  constructor(
    private readonly reportScheduleService: ReportScheduleService,
  ) {}

  @Post()
  @UsePipes(new ZodValidationPipe(createReportScheduleSchema))
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateReportScheduleInput,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can create report schedules');
    }

    const data = await this.reportScheduleService.create(body, user.id);
    return { data, meta: null, error: null };
  }

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('branchId') branchId?: string,
    @Query('isActive') isActiveStr?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can view report schedules');
    }

    const isActive = isActiveStr !== undefined ? isActiveStr === 'true' : undefined;
    const limit = limitStr ? parseInt(limitStr, 10) : 20;

    const result = await this.reportScheduleService.findAll({
      branchId,
      isActive,
      cursor,
      limit,
    });

    return { data: result.data, meta: result.meta, error: null };
  }

  @Get(':id')
  async findById(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can view report schedules');
    }

    const data = await this.reportScheduleService.findById(id);
    return { data, meta: null, error: null };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: UpdateReportScheduleInput,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can update report schedules');
    }

    const parsed = updateReportScheduleSchema.parse(body);
    const data = await this.reportScheduleService.update(id, parsed);
    return { data, meta: null, error: null };
  }

  @Delete(':id')
  async delete(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can delete report schedules');
    }

    const data = await this.reportScheduleService.delete(id);
    return { data, meta: null, error: null };
  }
}
