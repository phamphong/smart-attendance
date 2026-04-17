import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReportProcessor } from './report.processor';
import { ReportsService } from './reports.service';

describe('ReportProcessor', () => {
  let processor: ReportProcessor;
  let reportsService: Partial<ReportsService>;

  beforeEach(() => {
    reportsService = {
      generateFromSchedule: vi.fn().mockResolvedValue({
        data: [],
        format: 'xlsx',
        history: { id: 'hist-1' },
      }),
    };
    processor = new ReportProcessor(reportsService as ReportsService);
  });

  describe('process', () => {
    it('calls generateFromSchedule with scheduleId from job data', async () => {
      const job = {
        name: 'generate-scheduled',
        data: { scheduleId: 'schedule-1' },
      } as any;

      const result = await processor.process(job);

      expect(reportsService.generateFromSchedule).toHaveBeenCalledWith('schedule-1');
      expect(result).toMatchObject({ format: 'xlsx' });
    });

    it('returns undefined for unknown job names', async () => {
      const job = { name: 'unknown-job', data: {} } as any;

      const result = await processor.process(job);

      expect(reportsService.generateFromSchedule).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });
  });
});
