import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AttendanceProcessor } from './attendance.processor';
import { AttendanceService } from './attendance.service';

describe('AttendanceProcessor', () => {
  let processor: AttendanceProcessor;
  let attendanceService: Partial<AttendanceService>;

  beforeEach(() => {
    attendanceService = {
      markAbsentForDate: vi.fn().mockResolvedValue({ marked: 5, skipped: 2 }),
    };
    processor = new AttendanceProcessor(attendanceService as AttendanceService);
  });

  describe('process', () => {
    it('calls markAbsentForDate with the date from job data', async () => {
      const job = { name: 'mark-absent', data: { date: '2026-04-15' } } as any;

      const result = await processor.process(job);

      expect(attendanceService.markAbsentForDate).toHaveBeenCalledWith('2026-04-15');
      expect(result).toEqual({ marked: 5, skipped: 2 });
    });

    it('returns undefined for unknown job names', async () => {
      const job = { name: 'unknown-job', data: {} } as any;

      const result = await processor.process(job);

      expect(attendanceService.markAbsentForDate).not.toHaveBeenCalled();
      expect(result).toBeUndefined();
    });
  });
});
