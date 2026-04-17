import { describe, it, expect, vi, beforeEach } from 'vitest';

// Use vi.hoisted to declare mocks referenced in vi.mock factories
const { mockSendMail, mockCreateTransport } = vi.hoisted(() => {
  const mockSendMail = vi.fn();
  const mockCreateTransport = vi.fn().mockReturnValue({ sendMail: mockSendMail });
  return { mockSendMail, mockCreateTransport };
});

// Mock nodemailer
vi.mock('nodemailer', () => ({
  default: {
    createTransport: mockCreateTransport,
  },
  createTransport: mockCreateTransport,
}));

import { EmailService } from './email.service';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('EmailService', () => {
  let service: EmailService;

  beforeEach(() => {
    vi.clearAllMocks();
    // Restore createTransport mock after clearAllMocks
    mockCreateTransport.mockReturnValue({ sendMail: mockSendMail });
    service = new EmailService();
  });

  // ─── sendEmail ─────────────────────────────────────────────────────────────

  describe('sendEmail', () => {
    it('should create transporter and send email via nodemailer', async () => {
      mockSendMail.mockResolvedValue({ messageId: 'test-id' });

      await service.sendEmail('test@example.com', 'Test Subject', '<p>Test</p>');

      expect(mockSendMail).toHaveBeenCalledWith({
        from: expect.any(String),
        to: 'test@example.com',
        subject: 'Test Subject',
        html: '<p>Test</p>',
      });
    });

    it('should not throw when sendMail throws (logs error instead)', async () => {
      mockSendMail.mockRejectedValue(new Error('SMTP error'));

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(
        service.sendEmail('fail@example.com', 'Test', '<p>Test</p>'),
      ).resolves.toBeUndefined();
      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('[EMAIL] Failed to send to fail@example.com'),
        expect.any(Error),
      );
      consoleSpy.mockRestore();
    });
  });

  // ─── sendReportEmail ───────────────────────────────────────────────────────

  describe('sendReportEmail', () => {
    it('should send email to all recipients', async () => {
      mockSendMail.mockResolvedValue({ messageId: 'test-id' });

      const recipients = ['a@example.com', 'b@example.com', 'c@example.com'];
      const reportData = {
        periodStart: '2024-01-01',
        periodEnd: '2024-01-31',
        records: [{}, {}, {}],
      };

      await service.sendReportEmail(recipients, 'Monthly Report', reportData);

      expect(mockSendMail).toHaveBeenCalledTimes(3);
      expect(mockSendMail).toHaveBeenNthCalledWith(1, expect.objectContaining({ to: 'a@example.com' }));
      expect(mockSendMail).toHaveBeenNthCalledWith(2, expect.objectContaining({ to: 'b@example.com' }));
      expect(mockSendMail).toHaveBeenNthCalledWith(3, expect.objectContaining({ to: 'c@example.com' }));
    });

    it('should include report period info in email HTML', async () => {
      mockSendMail.mockResolvedValue({ messageId: 'test-id' });

      const reportData = {
        periodStart: '2024-01-01',
        periodEnd: '2024-01-31',
        records: [{}],
      };

      await service.sendReportEmail(['user@example.com'], 'Report', reportData);

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('2024-01-01'),
        }),
      );
      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('2024-01-31'),
        }),
      );
    });

    it('should include total records count in email HTML', async () => {
      mockSendMail.mockResolvedValue({ messageId: 'test-id' });

      const reportData = {
        periodStart: '2024-01-01',
        periodEnd: '2024-01-31',
        records: [{}, {}, {}, {}, {}],
      };

      await service.sendReportEmail(['user@example.com'], 'Report', reportData);

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('5'),
        }),
      );
    });

    it('should handle empty recipients list gracefully', async () => {
      await service.sendReportEmail([], 'Report', {});

      expect(mockSendMail).not.toHaveBeenCalled();
    });

    it('should handle non-array records data gracefully', async () => {
      mockSendMail.mockResolvedValue({ messageId: 'test-id' });

      const reportData = { periodStart: '2024-01-01', periodEnd: '2024-01-31' };

      await service.sendReportEmail(['user@example.com'], 'Report', reportData);

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          html: expect.stringContaining('0'),
        }),
      );
    });

    it('should continue sending to other recipients if one fails', async () => {
      mockSendMail
        .mockRejectedValueOnce(new Error('SMTP error'))
        .mockResolvedValueOnce({ messageId: 'ok' });

      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      await service.sendReportEmail(
        ['fail@example.com', 'ok@example.com'],
        'Report',
        { periodStart: '2024-01-01', periodEnd: '2024-01-31', records: [] },
      );

      expect(mockSendMail).toHaveBeenCalledTimes(2);
      expect(consoleSpy).toHaveBeenCalledTimes(1);
      consoleSpy.mockRestore();
    });
  });
});
