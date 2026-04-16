import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { Dialog, DialogFooter } from '@/components/ui/dialog';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
} from '@/components/ui/table';
import { Plus, Pencil, Trash2, Play, Pause } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Branch {
  id: string;
  name: string;
}

interface GenerateResult {
  [key: string]: unknown;
}

interface ReportHistory {
  id: string;
  generatedAt: string;
  periodStart: string;
  periodEnd: string;
  status: 'completed' | 'failed' | 'pending';
  format: string;
  branchName?: string;
}

interface ReportSchedule {
  id: string;
  name: string;
  periodType: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  cutoffDay?: number;
  cutoffDayOfWeek?: number;
  cutoffTime: string;
  format: 'xlsx' | 'pdf' | 'both';
  recipients: string[];
  branchId?: string;
  isActive: boolean;
}

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const defaultScheduleForm = {
  name: '',
  periodType: 'monthly' as ReportSchedule['periodType'],
  cutoffDay: '1',
  cutoffDayOfWeek: '1',
  cutoffTime: '08:00',
  format: 'xlsx' as ReportSchedule['format'],
  recipients: '',
  branchId: '',
};

// ─── Generate Tab ─────────────────────────────────────────────────────────────

function GenerateTab() {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [branchId, setBranchId] = useState('');
  const [format, setFormat] = useState<'xlsx' | 'pdf'>('xlsx');
  const [result, setResult] = useState<GenerateResult | null>(null);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      api.post<GenerateResult>('/reports/generate', {
        startDate,
        endDate,
        branchId: branchId || undefined,
        format,
      }),
    onSuccess: (data) => setResult(data),
  });

  const handleGenerate = () => {
    if (!startDate || !endDate) return;
    setResult(null);
    generateMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Generate Report</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Branch (optional)</label>
              <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
              <Select value={format} onChange={(e) => setFormat(e.target.value as 'xlsx' | 'pdf')}>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="pdf">PDF</option>
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              onClick={handleGenerate}
              disabled={generateMutation.isPending || !startDate || !endDate}
            >
              {generateMutation.isPending ? 'Generating...' : 'Generate Report'}
            </Button>
            {generateMutation.isError && (
              <span className="text-sm text-red-500">
                {(generateMutation.error as Error)?.message ?? 'Generation failed'}
              </span>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Result preview */}
      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Report Preview</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {Array.isArray(result) ? (
              <Table>
                <TableHead>
                  <TableRow>
                    {Object.keys((result as Record<string, unknown>[])[0] ?? {}).map((key) => (
                      <TableHeaderCell key={key}>{key}</TableHeaderCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(result as Record<string, unknown>[]).map((row, i) => (
                    <TableRow key={i}>
                      {Object.values(row).map((val, j) => (
                        <TableCell key={j} className="text-sm text-gray-700">
                          {String(val ?? '—')}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <pre className="text-xs text-gray-700 bg-gray-50 p-4 rounded overflow-auto max-h-80">
                {JSON.stringify(result, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ─── Schedules Tab ────────────────────────────────────────────────────────────

function SchedulesTab() {
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editSchedule, setEditSchedule] = useState<ReportSchedule | null>(null);
  const [form, setForm] = useState(defaultScheduleForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const { data: schedules = [], isLoading } = useQuery<ReportSchedule[]>({
    queryKey: ['report-schedules'],
    queryFn: () => api.get('/report-schedules'),
  });

  const createMutation = useMutation({
    mutationFn: (data: unknown) => api.post('/report-schedules', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['report-schedules'] });
      setDialogOpen(false);
      setForm(defaultScheduleForm);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) =>
      api.patch(`/report-schedules/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['report-schedules'] });
      setEditSchedule(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/report-schedules/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['report-schedules'] });
      setDeleteId(null);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.patch(`/report-schedules/${id}`, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['report-schedules'] }),
  });

  const openEdit = (s: ReportSchedule) => {
    setEditSchedule(s);
    setForm({
      name: s.name,
      periodType: s.periodType,
      cutoffDay: String(s.cutoffDay ?? 1),
      cutoffDayOfWeek: String(s.cutoffDayOfWeek ?? 1),
      cutoffTime: s.cutoffTime,
      format: s.format,
      recipients: s.recipients.join(', '),
      branchId: s.branchId ?? '',
    });
  };

  const buildPayload = () => ({
    name: form.name,
    periodType: form.periodType,
    cutoffDay: form.periodType !== 'weekly' ? parseInt(form.cutoffDay) : undefined,
    cutoffDayOfWeek: form.periodType === 'weekly' ? parseInt(form.cutoffDayOfWeek) : undefined,
    cutoffTime: form.cutoffTime,
    format: form.format,
    recipients: form.recipients.split(',').map((e) => e.trim()).filter(Boolean),
    branchId: form.branchId || undefined,
  });

  const ScheduleForm = (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
        <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Monthly HR Report" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Period Type</label>
          <Select value={form.periodType} onChange={(e) => setForm({ ...form, periodType: e.target.value as ReportSchedule['periodType'] })}>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="yearly">Yearly</option>
          </Select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Format</label>
          <Select value={form.format} onChange={(e) => setForm({ ...form, format: e.target.value as ReportSchedule['format'] })}>
            <option value="xlsx">Excel (.xlsx)</option>
            <option value="pdf">PDF</option>
            <option value="both">Both</option>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {form.periodType === 'weekly' ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Day of Week</label>
            <Select value={form.cutoffDayOfWeek} onChange={(e) => setForm({ ...form, cutoffDayOfWeek: e.target.value })}>
              {DAYS_OF_WEEK.map((d, i) => (
                <option key={i} value={i}>{d}</option>
              ))}
            </Select>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Day of Month</label>
            <Input
              type="number"
              min={1}
              max={28}
              value={form.cutoffDay}
              onChange={(e) => setForm({ ...form, cutoffDay: e.target.value })}
            />
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Cutoff Time</label>
          <Input type="time" value={form.cutoffTime} onChange={(e) => setForm({ ...form, cutoffTime: e.target.value })} />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Recipients (comma-separated emails)</label>
        <Input value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })} placeholder="hr@company.com, admin@company.com" />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Branch Filter (optional)</label>
        <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
          <option value="">All Branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setForm(defaultScheduleForm);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4 mr-2" />
          Add Schedule
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Name</TableHeaderCell>
                  <TableHeaderCell>Period</TableHeaderCell>
                  <TableHeaderCell>Format</TableHeaderCell>
                  <TableHeaderCell>Recipients</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {schedules.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                      No schedules configured
                    </TableCell>
                  </TableRow>
                ) : (
                  schedules.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="capitalize">{s.periodType}</TableCell>
                      <TableCell className="uppercase text-xs">{s.format}</TableCell>
                      <TableCell className="text-xs text-gray-500 max-w-[160px] truncate">
                        {s.recipients.join(', ')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={s.isActive ? 'success' : 'outline'}>
                          {s.isActive ? 'Active' : 'Paused'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            title={s.isActive ? 'Pause' : 'Activate'}
                            onClick={() => toggleMutation.mutate({ id: s.id, isActive: !s.isActive })}
                          >
                            {s.isActive ? (
                              <Pause className="h-4 w-4 text-yellow-600" />
                            ) : (
                              <Play className="h-4 w-4 text-green-600" />
                            )}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(s)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(s.id)}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="Add Report Schedule">
        <div className="overflow-y-auto max-h-[60vh]">{ScheduleForm}</div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button onClick={() => createMutation.mutate(buildPayload())} disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating...' : 'Create Schedule'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editSchedule} onClose={() => setEditSchedule(null)} title={`Edit: ${editSchedule?.name}`}>
        <div className="overflow-y-auto max-h-[60vh]">{ScheduleForm}</div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditSchedule(null)}>Cancel</Button>
          <Button
            onClick={() => editSchedule && updateMutation.mutate({ id: editSchedule.id, data: buildPayload() })}
            disabled={updateMutation.isPending}
          >
            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Schedule">
        <p className="text-gray-600">Are you sure you want to delete this schedule? This cannot be undone.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={() => deleteId && deleteMutation.mutate(deleteId)}
            disabled={deleteMutation.isPending}
          >
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab() {
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  const { data, isLoading } = useQuery<{ items: ReportHistory[]; total: number }>({
    queryKey: ['reports-history', page],
    queryFn: () => api.get(`/reports/history?${params.toString()}`),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const statusVariant = (status: ReportHistory['status']) => {
    if (status === 'completed') return 'success' as const;
    if (status === 'failed') return 'destructive' as const;
    return 'warning' as const;
  };

  const fmt = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const fmtDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Generated At</TableHeaderCell>
                  <TableHeaderCell>Period</TableHeaderCell>
                  <TableHeaderCell>Branch</TableHeaderCell>
                  <TableHeaderCell>Format</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-gray-400 py-8">
                      No report history
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="text-sm">{fmt(item.generatedAt)}</TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {fmtDate(item.periodStart)} – {fmtDate(item.periodEnd)}
                      </TableCell>
                      <TableCell className="text-sm text-gray-500">
                        {item.branchName ?? 'All'}
                      </TableCell>
                      <TableCell className="uppercase text-xs">{item.format}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(item.status)} className="capitalize">
                          {item.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span>
            Page {page} of {totalPages} ({total} total)
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

type Tab = 'generate' | 'schedules' | 'history';

export function ReportsPage() {
  const [tab, setTab] = useState<Tab>('generate');

  const tabs: { key: Tab; label: string }[] = [
    { key: 'generate', label: 'Generate' },
    { key: 'schedules', label: 'Schedules' },
    { key: 'history', label: 'History' },
  ];

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Reports</h2>

      {/* Tab bar */}
      <div className="flex gap-1 border-b border-gray-200">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === t.key
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'generate' && <GenerateTab />}
      {tab === 'schedules' && <SchedulesTab />}
      {tab === 'history' && <HistoryTab />}
    </div>
  );
}
