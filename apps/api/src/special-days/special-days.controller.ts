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
} from '@nestjs/common';
import { SpecialDaysService } from './special-days.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  createSpecialDaySchema,
  updateSpecialDaySchema,
  UserRole,
  SpecialDayScope,
} from '@smart-attendance/shared';
import type {
  CreateSpecialDayInput,
  UpdateSpecialDayInput,
} from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  email?: string;
  name?: string;
  branchId?: string;
}

@Controller('api/special-days')
export class SpecialDaysController {
  constructor(private readonly specialDaysService: SpecialDaysService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    const parsed = new ZodValidationPipe(createSpecialDaySchema).transform(
      body,
    ) as CreateSpecialDayInput;

    // Admin can create any scope; Manager can only create branch scope for their own branch
    if (user.role === UserRole.ADMIN) {
      // No additional restriction
    } else if (user.role === UserRole.MANAGER) {
      if (parsed.scope !== SpecialDayScope.BRANCH) {
        throw new ForbiddenException(
          'Managers can only create branch-scoped special days',
        );
      }
      if (parsed.branchId !== user.branchId) {
        throw new ForbiddenException(
          'Managers can only create special days for their own branch',
        );
      }
    } else {
      throw new ForbiddenException(
        'Only admins or managers can create special days',
      );
    }

    const data = await this.specialDaysService.create(parsed, user.id);
    return { data, meta: null, error: null };
  }

  @Get()
  async findByDateRange(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('branchId') branchId?: string,
  ) {
    const data = await this.specialDaysService.findByDateRange(
      startDate,
      endDate,
      branchId,
    );
    return { data, meta: null, error: null };
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    const data = await this.specialDaysService.findById(id);
    return { data, meta: null, error: null };
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Body() body: unknown,
  ) {
    const parsed = new ZodValidationPipe(updateSpecialDaySchema).transform(
      body,
    ) as UpdateSpecialDayInput;

    if (user.role === UserRole.ADMIN) {
      // Admin can update any
    } else if (user.role === UserRole.MANAGER) {
      // Manager can only update branch-scoped days for their own branch
      const existing = await this.specialDaysService.findById(id);
      if (existing.scope !== SpecialDayScope.BRANCH) {
        throw new ForbiddenException(
          'Managers can only update branch-scoped special days',
        );
      }
      if (existing.branchId !== user.branchId) {
        throw new ForbiddenException(
          'Managers can only update special days for their own branch',
        );
      }
    } else {
      throw new ForbiddenException(
        'Only admins or managers can update special days',
      );
    }

    const data = await this.specialDaysService.update(id, parsed);
    return { data, meta: null, error: null };
  }

  @Delete(':id')
  async delete(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    if (user.role === UserRole.ADMIN) {
      // Admin can delete any
    } else if (user.role === UserRole.MANAGER) {
      const existing = await this.specialDaysService.findById(id);
      if (existing.scope !== SpecialDayScope.BRANCH) {
        throw new ForbiddenException(
          'Managers can only delete branch-scoped special days',
        );
      }
      if (existing.branchId !== user.branchId) {
        throw new ForbiddenException(
          'Managers can only delete special days for their own branch',
        );
      }
    } else {
      throw new ForbiddenException(
        'Only admins or managers can delete special days',
      );
    }

    const data = await this.specialDaysService.delete(id);
    return { data, meta: null, error: null };
  }
}
