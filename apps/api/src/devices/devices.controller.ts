import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  UsePipes,
} from '@nestjs/common';
import { DevicesService } from './devices.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { bindDeviceSchema } from '@smart-attendance/shared';
import type { BindDeviceInput } from '@smart-attendance/shared';
import { UserRole } from '@smart-attendance/shared';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';

interface AuthUser {
  id: string;
  role?: UserRole;
  email?: string;
  name?: string;
}

@Controller('api/devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post('bind')
  @UsePipes(new ZodValidationPipe(bindDeviceSchema))
  async bindDevice(
    @CurrentUser() user: AuthUser,
    @Body() body: BindDeviceInput,
  ) {
    const device = await this.devicesService.bindDevice(user.id, body);
    return { data: device, error: null };
  }

  @Delete(':id/unbind')
  async unbindDevice(
    @Param('id') deviceId: string,
    @CurrentUser() user: AuthUser,
  ) {
    // Check if admin or device owner
    const device = await this.devicesService.getActiveDevice(user.id);
    const isAdmin = user.role === UserRole.ADMIN;
    const isOwner = device?.id === deviceId;

    // Also check if the user owns the device directly by looking it up
    const allUserDevices = await this.devicesService.getUserDevices(user.id);
    const ownsDevice = allUserDevices.some((d) => d.id === deviceId);

    if (!isAdmin && !ownsDevice) {
      throw new ForbiddenException('You do not have permission to unbind this device');
    }

    const result = await this.devicesService.unbindDevice(deviceId, user.id);
    return { data: result, error: null };
  }

  @Get('my')
  async getMyDevices(@CurrentUser() user: AuthUser) {
    const userDevices = await this.devicesService.getUserDevices(user.id);
    return { data: userDevices, error: null };
  }

  @Get('active')
  async getActiveDevice(@CurrentUser() user: AuthUser) {
    const device = await this.devicesService.getActiveDevice(user.id);
    return { data: device, error: null };
  }
}
