import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UsePipes,
} from '@nestjs/common';
import { BranchesService } from './branches.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  createBranchSchema,
  updateBranchSchema,
  addWifiConfigSchema,
  workScheduleSchema,
} from '@smart-attendance/shared';
import type {
  CreateBranchInput,
  UpdateBranchInput,
  AddWifiConfigInput,
  WorkScheduleInput,
} from '@smart-attendance/shared';
import { UserRole } from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  email?: string;
  name?: string;
}

@Controller('api/branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  // ─── Branch CRUD ─────────────────────────────────────────────────────────────

  @Post()
  @UsePipes(new ZodValidationPipe(createBranchSchema))
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateBranchInput,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can create branches');
    }
    const data = await this.branchesService.create(body);
    return { data, meta: null, error: null };
  }

  @Get()
  async findAll(
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    const limit = limitStr ? parseInt(limitStr, 10) : 20;
    const result = await this.branchesService.findAll({ cursor, limit });
    return { data: result.data, meta: result.meta, error: null };
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    const data = await this.branchesService.findById(id);
    return { data, meta: null, error: null };
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can update branches');
    }
    const parsed = new ZodValidationPipe(updateBranchSchema).transform(body);
    const data = await this.branchesService.update(id, parsed as UpdateBranchInput);
    return { data, meta: null, error: null };
  }

  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can delete branches');
    }
    const data = await this.branchesService.delete(id);
    return { data, meta: null, error: null };
  }

  // ─── WiFi Config ─────────────────────────────────────────────────────────────

  @Post(':id/wifi')
  async addWifiConfig(
    @Param('id') branchId: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can manage WiFi configs');
    }
    const parsed = new ZodValidationPipe(addWifiConfigSchema).transform(body);
    const data = await this.branchesService.addWifiConfig(branchId, parsed as AddWifiConfigInput);
    return { data, meta: null, error: null };
  }

  @Delete(':branchId/wifi/:wifiId')
  async removeWifiConfig(
    @Param('branchId') branchId: string,
    @Param('wifiId') wifiId: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can manage WiFi configs');
    }
    // branchId param available for context/validation if needed
    void branchId;
    const data = await this.branchesService.removeWifiConfig(wifiId);
    return { data, meta: null, error: null };
  }

  @Get(':id/wifi')
  async getWifiConfigs(@Param('id') branchId: string) {
    const data = await this.branchesService.getWifiConfigs(branchId);
    return { data, meta: null, error: null };
  }

  // ─── Work Schedule ───────────────────────────────────────────────────────────

  @Patch(':id/schedule')
  async updateSchedule(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    if (user.role !== UserRole.ADMIN && user.role !== UserRole.MANAGER) {
      throw new ForbiddenException('Only admins or managers can update work schedules');
    }
    const parsed = new ZodValidationPipe(workScheduleSchema).transform(body);
    const data = await this.branchesService.updateWorkSchedule(id, parsed as WorkScheduleInput);
    return { data, meta: null, error: null };
  }
}
