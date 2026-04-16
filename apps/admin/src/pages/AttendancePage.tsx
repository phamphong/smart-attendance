import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
} from '@/components/ui/table';

interface Branch {
  id: string;
  name: string;
}

interface AttendanceRecord {
  id: string;
  userId: string;
  userName?: string;
  checkIn?: string;
  checkOut?: string;
  status: 'on_time' | 'late' | 'absent' | 'early_leave' | 'manual';
  method?: string;
  isManual?: boolean;
  date: string;
}

const statusConfig: Record<string, { label: string; variant: 'success' | 'warning' | 'destructive' | 'default' | 'outline' }> = {
  on_time: { label: 'On Time', variant: 'success' },
  late: { label: 'Late', variant: 'warning' },
  absent: { label: 'Absent', variant: 'destructive' },
  early_leave: { label: 'Early Leave', variant: 'default' },
  manual: { label: 'Manual', variant: 'outline' },
};

function formatTime(isoString?: string) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function todayDate() {
  return new Date().toISOString().split('T')[0];
}

export function AttendancePage() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayDate());
  const [branchId, setBranchId] = useState(user?.branchId ?? '');
  const [manualOnly, setManualOnly] = useState(false);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
    enabled: user?.role === 'admin',
  });

  const params = new URLSearchParams();
  if (date) params.set('date', date);
  if (branchId) params.set('branchId', branchId);
  if (manualOnly) params.set('isManual', 'true');

  const { data: records = [], isLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['attendance', date, branchId, manualOnly],
    queryFn: () => api.get(`/attendance?${params.toString()}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Attendance</h2>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Date</label>
          <Input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-40"
          />
        </div>
        {user?.role === 'admin' && (
          <div>
            <label className="block text-xs text-gray-500 mb-1">Branch</label>
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-48">
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
        )}
        <div className="flex items-center gap-2 mt-4">
          <input
            type="checkbox"
            id="manualOnly"
            checked={manualOnly}
            onChange={(e) => setManualOnly(e.target.checked)}
            className="rounded"
          />
          <label htmlFor="manualOnly" className="text-sm text-gray-700">Manual entries only</label>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Employee</TableHeaderCell>
                  <TableHeaderCell>Check In</TableHeaderCell>
                  <TableHeaderCell>Check Out</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell>Method</TableHeaderCell>
                  <TableHeaderCell>Manual</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                      No attendance records for this date
                    </TableCell>
                  </TableRow>
                ) : (
                  records.map((rec) => {
                    const sc = statusConfig[rec.status] ?? { label: rec.status, variant: 'outline' as const };
                    return (
                      <TableRow key={rec.id}>
                        <TableCell className="font-medium">{rec.userName ?? rec.userId}</TableCell>
                        <TableCell>{formatTime(rec.checkIn)}</TableCell>
                        <TableCell>{formatTime(rec.checkOut)}</TableCell>
                        <TableCell>
                          <Badge variant={sc.variant}>{sc.label}</Badge>
                        </TableCell>
                        <TableCell className="text-gray-500 text-sm capitalize">
                          {rec.method ?? '—'}
                        </TableCell>
                        <TableCell>
                          {rec.isManual ? (
                            <Badge variant="warning">Manual</Badge>
                          ) : (
                            <span className="text-gray-300 text-xs">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
