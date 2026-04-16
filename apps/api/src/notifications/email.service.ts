import { Injectable } from '@nestjs/common';

@Injectable()
export class EmailService {
  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    // TODO: integrate with nodemailer/provider
    console.log(`[EMAIL] To: ${to}, Subject: ${subject}, HTML length: ${html.length}`);
  }
}
