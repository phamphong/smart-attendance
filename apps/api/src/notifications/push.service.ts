import { Injectable } from '@nestjs/common';

@Injectable()
export class PushService {
  async sendPush(userId: string, title: string, body: string): Promise<void> {
    // TODO: Integrate with Expo push notifications
    // For now, just log
    console.log(`[PUSH] To: ${userId}, Title: ${title}, Body: ${body}`);
  }
}
