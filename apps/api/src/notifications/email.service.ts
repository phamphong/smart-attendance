import { Injectable } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private transporter: nodemailer.Transporter;

  constructor() {
    // Use env vars for SMTP config; fallback to ethereal for dev
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ethereal.email',
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER || '',
        pass: process.env.SMTP_PASS || '',
      },
    });
  }

  async sendEmail(to: string, subject: string, html: string): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || 'noreply@smartattendance.com',
        to,
        subject,
        html,
      });
    } catch (err) {
      console.error(`[EMAIL] Failed to send to ${to}:`, err);
    }
  }

  async sendReportEmail(recipients: string[], subject: string, reportData: any): Promise<void> {
    const html = this.buildReportHtml(reportData);
    for (const to of recipients) {
      await this.sendEmail(to, subject, html);
    }
  }

  private buildReportHtml(data: any): string {
    return `
      <h2>Smart Attendance Report</h2>
      <p>Period: ${data.periodStart} - ${data.periodEnd}</p>
      <p>Generated: ${new Date().toISOString()}</p>
      <p>Total records: ${Array.isArray(data.records) ? data.records.length : 0}</p>
      <p><em>Full report data attached.</em></p>
    `;
  }
}
