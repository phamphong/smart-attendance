import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { NotificationType } from '@smart-attendance/shared';
import type { UpdatePreferenceInput } from '@smart-attendance/shared';

interface AuthUser {
  id: string;
}

@Controller('api/notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly preferencesService: PreferencesService,
    private readonly pushService: PushService,
  ) {}

  @Post('register-push-token')
  async registerPushToken(@Body() body: { token: string }, @CurrentUser() user: AuthUser) {
    await this.pushService.registerToken(user.id, body.token);
    return { data: { success: true }, error: null };
  }

  @Get()
  async getNotifications(
    @CurrentUser() user: AuthUser,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    const data = await this.notificationsService.findByUser(user.id, {
      cursor,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
    return { data, meta: null, error: null };
  }

  @Get('unread-count')
  async getUnreadCount(@CurrentUser() user: AuthUser) {
    const count = await this.notificationsService.countUnread(user.id);
    return { data: { count }, meta: null, error: null };
  }

  @Patch(':id/read')
  async markAsRead(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    const data = await this.notificationsService.markAsRead(id, user.id);
    return { data, meta: null, error: null };
  }

  @Get('preferences')
  async getPreferences(@CurrentUser() user: AuthUser) {
    const data = await this.preferencesService.getPreferences(user.id);
    return { data, meta: null, error: null };
  }

  @Patch('preferences')
  async updatePreference(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdatePreferenceInput,
  ) {
    const { type, ...update } = body;
    const data = await this.preferencesService.updatePreference(
      user.id,
      type as NotificationType,
      update,
    );
    return { data, meta: null, error: null };
  }
}
