import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';
import { EmailService } from './email.service';
import { ReminderService } from './reminder.service';
import { NotificationEventsService } from './notification-events.service';
import { NotificationsController } from './notifications.controller';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    PreferencesService,
    PushService,
    EmailService,
    ReminderService,
    NotificationEventsService,
  ],
  exports: [
    NotificationsService,
    NotificationEventsService,
    PushService,
    EmailService,
  ],
})
export class NotificationsModule {}
