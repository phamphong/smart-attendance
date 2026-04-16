import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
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
import { Plus, Pencil, Trash2 } from 'lucide-react';

interface Branch {
  id: string;
  name: string;
}

interface SpecialDay {
  id: string;
  date: string;
  title: string;
  description?: string;
  type: 'holiday' | 'branch_off' | 'extra_work';
  scope: 'system' | 'branch';
  branchId?: string;
  streakMode?: 'chill_day' | 'all_hands' | 'bonus_round';
  customSchedule?: unknown;
  customLocation?: unknown;
}

const typeVariant: Record<string, 'destructive' | 'default' | 'success'> = {
  holiday: 'destructive',
  branch_off: 'default',
  extra_work: 'success',
};

const typeLabel: Record<string, string> = {
  holiday: 'Holiday',
  branch_off: 'Branch Off',
  extra_work: 'Extra Work',
};

const defaultForm = {
  date: '',
  title: '',
  description: '',
  type: 'holiday' as SpecialDay['type'],
  scope: 'system' as SpecialDay['scope'],
  branchId: '',
  streakMode: '' as '' | SpecialDay['streakMode'],
};

export function SpecialDaysPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editDay, setEditDay] = useState<SpecialDay | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);

  const { data: specialDays = [], isLoading } = useQuery<SpecialDay[]>({
    queryKey: ['special-days'],
    queryFn: () => api.get('/special-days'),
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const createMutation = useMutation({
    mutationFn: (data: unknown) => api.post('/special-days', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['special-days'] });
      setCreateOpen(false);
      setForm(defaultForm);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) => api.patch(`/special-days/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['special-days'] });
      setEditDay(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/special-days/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['special-days'] });
      setDeleteId(null);
    },
  });

  const openEdit = (day: SpecialDay) => {
    setEditDay(day);
    setForm({
      date: day.date,
      title: day.title,
      description: day.description ?? '',
      type: day.type,
      scope: day.scope,
      branchId: day.branchId ?? '',
      streakMode: day.streakMode ?? '',
    });
  };

  const buildPayload = () => ({
    date: form.date,
    title: form.title,
    description: form.description || undefined,
    type: form.type,
    scope: form.scope,
    branchId: form.scope === 'branch' ? form.branchId || undefined : undefined,
    streakMode: form.type === 'extra_work' && form.streakMode ? form.streakMode : undefined,
  });

  const sorted = [...specialDays].sort((a, b) => a.date.localeCompare(b.date));

  const SpecialDayForm = (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
        <Input
          type="date"
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Title</label>
        <Input
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="e.g. New Year's Day"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
        <Input
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Optional description"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Type</label>
        <div className="flex gap-4">
          {(['holiday', 'branch_off', 'extra_work'] as const).map((t) => (
            <label key={t} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="type"
                value={t}
                checked={form.type === t}
                onChange={() => setForm({ ...form, type: t })}
              />
              {typeLabel[t]}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Scope</label>
        <div className="flex gap-4">
          {(['system', 'branch'] as const).map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="radio"
                name="scope"
                value={s}
                checked={form.scope === s}
                onChange={() => setForm({ ...form, scope: s })}
              />
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </label>
          ))}
        </div>
      </div>
      {form.scope === 'branch' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Branch</label>
          <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
            <option value="">Select branch</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        </div>
      )}
      {form.type === 'extra_work' && (
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Streak Mode</label>
          <Select value={form.streakMode} onChange={(e) => setForm({ ...form, streakMode: e.target.value as SpecialDay['streakMode'] })}>
            <option value="">None</option>
            <option value="chill_day">Chill Day</option>
            <option value="all_hands">All Hands</option>
            <option value="bonus_round">Bonus Round</option>
          </Select>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Special Days</h2>
        <Button onClick={() => { setForm(defaultForm); setCreateOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />
          Add Special Day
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
                  <TableHeaderCell>Date</TableHeaderCell>
                  <TableHeaderCell>Title</TableHeaderCell>
                  <TableHeaderCell>Type</TableHeaderCell>
                  <TableHeaderCell>Scope</TableHeaderCell>
                  <TableHeaderCell>Description</TableHeaderCell>
                  <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {sorted.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-gray-400 py-8">
                      No special days configured
                    </TableCell>
                  </TableRow>
                ) : (
                  sorted.map((day) => (
                    <TableRow key={day.id}>
                      <TableCell className="font-mono text-sm">{day.date}</TableCell>
                      <TableCell className="font-medium">{day.title}</TableCell>
                      <TableCell>
                        <Badge variant={typeVariant[day.type] ?? 'outline'}>
                          {typeLabel[day.type] ?? day.type}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-gray-500 capitalize">{day.scope}</span>
                        {day.scope === 'branch' && day.branchId && (
                          <span className="text-xs text-gray-400 ml-1">
                            ({branches.find((b) => b.id === day.branchId)?.name ?? day.branchId})
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-gray-500 max-w-xs truncate">
                        {day.description ?? '—'}
                        {day.streakMode && (
                          <Badge variant="outline" className="ml-2 capitalize">
                            {day.streakMode.replace(/_/g, ' ')}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(day)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(day.id)}>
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
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add Special Day">
        {SpecialDayForm}
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button onClick={() => createMutation.mutate(buildPayload())} disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating...' : 'Create'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editDay} onClose={() => setEditDay(null)} title={`Edit: ${editDay?.title}`}>
        {SpecialDayForm}
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditDay(null)}>Cancel</Button>
          <Button onClick={() => editDay && updateMutation.mutate({ id: editDay.id, data: buildPayload() })} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Special Day">
        <p className="text-gray-600">Are you sure you want to delete this special day?</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="destructive" onClick={() => deleteId && deleteMutation.mutate(deleteId)} disabled={deleteMutation.isPending}>
            {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
