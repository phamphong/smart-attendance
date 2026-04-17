import { Module, Global } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

@Global()
@Module({
  imports: [
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_URL ? new URL(process.env.REDIS_URL).hostname : 'localhost',
        port: process.env.REDIS_URL ? parseInt(new URL(process.env.REDIS_URL).port || '6379') : 6379,
      },
    }),
    BullModule.registerQueue(
      { name: 'attendance' },
      { name: 'leaderboard' },
      { name: 'notifications' },
      { name: 'reports' },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
