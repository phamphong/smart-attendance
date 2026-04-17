import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { DevicesService } from '../devices/devices.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserRole, updateUserSchema } from '@smart-attendance/shared';
import type { UpdateUserInput } from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  branchId?: string;
}

@Controller('api/users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly devicesService: DevicesService,
  ) {}

  @Get()
  async findAll(
    @CurrentUser() user: AuthUser,
    @Query('branchId') branchId?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limitStr?: string,
  ) {
    const limit = limitStr ? parseInt(limitStr, 10) : 20;

    // Managers can only see their own branch employees
    let effectiveBranchId = branchId;
    if (user.role === UserRole.MANAGER) {
      effectiveBranchId = user.branchId;
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins or managers can list users');
    }

    const result = await this.usersService.findAll({
      branchId: effectiveBranchId,
      role: role as UserRole | undefined,
      status,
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
      throw new ForbiddenException('Only admins or managers can view user details');
    }

    const found = await this.usersService.findById(id);

    // Managers can only view users in their own branch
    if (user.role === UserRole.MANAGER && found.branchId !== user.branchId) {
      throw new NotFoundException(`User with id "${id}" not found`);
    }

    return { data: found, meta: null, error: null };
  }

  @Patch(':id')
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can update users');
    }

    const parsed = new ZodValidationPipe(updateUserSchema).transform(body) as UpdateUserInput;
    const data = await this.usersService.update(id, parsed);
    return { data, meta: null, error: null };
  }

  /**
   * Admin helper: unbind the user's active device. Convenience over
   * DELETE /api/devices/:deviceId/unbind which requires the device id.
   */
  @Delete(':id/device')
  async unbindDevice(
    @CurrentUser() user: AuthUser,
    @Param('id') userId: string,
  ) {
    if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only admins can unbind other users\' devices');
    }
    const active = await this.devicesService.getActiveDevice(userId);
    if (!active) {
      throw new NotFoundException('User has no active device');
    }
    await this.devicesService.unbindDevice(active.id, user.id);
    return { data: { success: true }, meta: null, error: null };
  }
}
