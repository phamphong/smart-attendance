import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { NotificationsService } from './notifications.service';
import { PreferencesService } from './preferences.service';
import { PushService } from './push.service';
import { EmailService } from './email.service';
import { ReminderService } from './reminder.service';
import { NotificationEventsService } from './notification-events.service';
import { NotificationsController } from './notifications.controller';
import { NotificationProcessor } from './notification.processor';
import { NotificationSchedulerService } from './notification-scheduler.service';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule, BullModule.registerQueue({ name: 'notifications' })],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    PreferencesService,
    PushService,
    EmailService,
    ReminderService,
    NotificationEventsService,
    NotificationProcessor,
    NotificationSchedulerService,
  ],
  exports: [
    NotificationsService,
    NotificationEventsService,
    PushService,
    EmailService,
  ],
})
export class NotificationsModule {}
