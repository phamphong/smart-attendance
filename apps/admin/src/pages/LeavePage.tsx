import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
} from '@/components/ui/table';
import { Check, X } from 'lucide-react';

interface LeaveRequest {
  id: string;
  userId: string;
  userName?: string;
  type: 'annual' | 'sick' | 'unpaid' | 'other';
  startDate: string;
  endDate: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: string;
}

const typeVariant: Record<string, 'default' | 'warning' | 'destructive' | 'outline'> = {
  annual: 'default',
  sick: 'warning',
  unpaid: 'destructive',
  other: 'outline',
};

const statusVariant: Record<string, 'warning' | 'success' | 'destructive' | 'outline'> = {
  pending: 'warning',
  approved: 'success',
  rejected: 'destructive',
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString();
}

export function LeavePage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pending' | 'all'>('pending');
  const [statusFilter, setStatusFilter] = useState('');

  const pendingQuery = useQuery<LeaveRequest[]>({
    queryKey: ['leaves', 'pending'],
    queryFn: () => api.get('/leaves?status=pending'),
  });

  const allQuery = useQuery<LeaveRequest[]>({
    queryKey: ['leaves', 'all', statusFilter],
    queryFn: () => api.get(`/leaves${statusFilter ? `?status=${statusFilter}` : ''}`),
    enabled: tab === 'all',
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/leaves/${id}/approve`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leaves'] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/leaves/${id}/reject`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['leaves'] });
    },
  });

  const pendingList = pendingQuery.data ?? [];
  const allList = allQuery.data ?? [];
  const displayList = tab === 'pending' ? pendingList : allList;
  const isLoading = tab === 'pending' ? pendingQuery.isLoading : allQuery.isLoading;

  // Build calendar: get unique dates from pending leaves
  const calendarMonth = new Date();
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  const approvedLeaves = allList.filter((l) => l.status === 'approved');
  const leaveDates = new Map<number, string[]>();
  approvedLeaves.forEach((l) => {
    const start = new Date(l.startDate);
    const end = new Date(l.endDate);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        if (!leaveDates.has(day)) leaveDates.set(day, []);
        leaveDates.get(day)!.push(l.userName ?? l.userId);
      }
    }
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Leave Management</h2>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {(['pending', 'all'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize ${
              tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t === 'pending' ? (
              <>
                Pending
                {pendingList.length > 0 && (
                  <span className="ml-2 bg-yellow-100 text-yellow-800 text-xs px-1.5 py-0.5 rounded-full">
                    {pendingList.length}
                  </span>
                )}
              </>
            ) : (
              'All Requests'
            )}
          </button>
        ))}
      </div>

      {tab === 'all' && (
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </Select>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Employee</TableHeaderCell>
                  <TableHeaderCell>Type</TableHeaderCell>
                  <TableHeaderCell>Date Range</TableHeaderCell>
                  <TableHeaderCell>Reason</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  {tab === 'pending' && <TableHeaderCell className="text-right">Actions</TableHeaderCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {displayList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                      {tab === 'pending' ? 'No pending leave requests' : 'No leave requests found'}
                    </TableCell>
                  </TableRow>
                ) : (
                  displayList.map((leave) => (
                    <TableRow key={leave.id}>
                      <TableCell className="font-medium">{leave.userName ?? leave.userId}</TableCell>
                      <TableCell>
                        <Badge variant={typeVariant[leave.type] ?? 'outline'} className="capitalize">
                          {leave.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatDate(leave.startDate)} – {formatDate(leave.endDate)}
                      </TableCell>
                      <TableCell className="text-sm text-gray-500 max-w-xs truncate">
                        {leave.reason ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[leave.status] ?? 'outline'} className="capitalize">
                          {leave.status}
                        </Badge>
                      </TableCell>
                      {tab === 'pending' && (
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => approveMutation.mutate(leave.id)}
                              disabled={approveMutation.isPending}
                              className="text-green-600 hover:text-green-700 hover:bg-green-50"
                            >
                              <Check className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => rejectMutation.mutate(leave.id)}
                              disabled={rejectMutation.isPending}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Team Calendar */}
      {tab === 'all' && (
        <Card>
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">
              Team Calendar — {calendarMonth.toLocaleDateString('default', { month: 'long', year: 'numeric' })}
            </h3>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="py-1 font-medium text-gray-500">{d}</div>
              ))}
              {Array.from({ length: firstDay }).map((_, i) => (
                <div key={`empty-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                const names = leaveDates.get(day);
                return (
                  <div
                    key={day}
                    title={names ? names.join(', ') : undefined}
                    className={`py-2 rounded text-xs relative ${
                      names && names.length > 0
                        ? 'bg-blue-100 text-blue-800 font-medium'
                        : 'text-gray-700 hover:bg-gray-50'
                    }`}
                  >
                    {day}
                    {names && names.length > 0 && (
                      <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 block w-1 h-1 rounded-full bg-blue-500" />
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
