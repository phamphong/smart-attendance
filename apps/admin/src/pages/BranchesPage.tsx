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
import { Plus, Pencil, Trash2, Wifi, WifiOff } from 'lucide-react';

interface WifiConfig {
  id?: string;   // present for existing configs loaded from BE
  ssid: string;
  bssid?: string;
}

interface WorkScheduleDay {
  start: string;
  end: string;
  isWorkday: boolean;
}

interface Branch {
  id: string;
  name: string;
  address: string;
  latitude?: number;
  longitude?: number;
  geofenceRadius?: number;
  locationMethod: 'wifi_only' | 'gps_only' | 'both';
  employeeCount?: number;
  wifiConfigs?: WifiConfig[];
  workSchedule?: Record<string, WorkScheduleDay>;
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const defaultForm = {
  name: '',
  address: '',
  latitude: '',
  longitude: '',
  geofenceRadius: '100',
  locationMethod: 'wifi_only' as Branch['locationMethod'],
};

const defaultSchedule = Object.fromEntries(
  DAYS.map((d) => [
    d,
    { start: '08:00', end: '17:00', isWorkday: d !== 'saturday' && d !== 'sunday' },
  ]),
);

export function BranchesPage() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [editBranch, setEditBranch] = useState<Branch | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [schedule, setSchedule] = useState<Record<string, WorkScheduleDay>>(defaultSchedule);
  const [wifiConfigs, setWifiConfigs] = useState<WifiConfig[]>([]);
  const [newWifi, setNewWifi] = useState({ ssid: '', bssid: '' });

  const { data: branches = [], isLoading } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const createMutation = useMutation({
    mutationFn: (data: unknown) => api.post('/branches', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branches'] });
      setCreateOpen(false);
      setForm(defaultForm);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) => api.patch(`/branches/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branches'] });
      setEditBranch(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/branches/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['branches'] });
      setDeleteId(null);
    },
  });

  const openEdit = (branch: Branch) => {
    setEditBranch(branch);
    setForm({
      name: branch.name,
      address: branch.address,
      latitude: branch.latitude?.toString() ?? '',
      longitude: branch.longitude?.toString() ?? '',
      geofenceRadius: branch.geofenceRadius?.toString() ?? '100',
      locationMethod: branch.locationMethod,
    });
    setSchedule(branch.workSchedule ?? defaultSchedule);
    setWifiConfigs(branch.wifiConfigs ?? []);
  };

  const handleCreate = () => {
    createMutation.mutate({
      ...form,
      latitude: form.latitude ? parseFloat(form.latitude) : undefined,
      longitude: form.longitude ? parseFloat(form.longitude) : undefined,
      geofenceRadius: parseInt(form.geofenceRadius),
      workSchedule: schedule,
    });
  };

  const handleUpdate = () => {
    if (!editBranch) return;
    updateMutation.mutate({
      id: editBranch.id,
      data: {
        ...form,
        latitude: form.latitude ? parseFloat(form.latitude) : undefined,
        longitude: form.longitude ? parseFloat(form.longitude) : undefined,
        geofenceRadius: parseInt(form.geofenceRadius),
        workSchedule: schedule,
        wifiConfigs,
      },
    });
  };

  const addWifi = () => {
    if (!newWifi.ssid) return;
    // New entries have no id — BE assigns one on insert.
    setWifiConfigs((prev) => [
      ...prev,
      { ssid: newWifi.ssid, bssid: newWifi.bssid || undefined },
    ]);
    setNewWifi({ ssid: '', bssid: '' });
  };

  const removeWifi = (idx: number) => {
    setWifiConfigs((prev) => prev.filter((_, i) => i !== idx));
  };

  const BranchForm = (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Branch name" />
        </div>
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
          <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Latitude</label>
          <Input type="number" step="any" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="0.0" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Longitude</label>
          <Input type="number" step="any" value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="0.0" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Geofence Radius (m)</label>
          <Input type="number" value={form.geofenceRadius} onChange={(e) => setForm({ ...form, geofenceRadius: e.target.value })} />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Location Method</label>
          <Select value={form.locationMethod} onChange={(e) => setForm({ ...form, locationMethod: e.target.value as Branch['locationMethod'] })}>
            <option value="gps">GPS</option>
            <option value="wifi">WiFi</option>
            <option value="both">Both</option>
          </Select>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">Work Schedule</p>
        <div className="space-y-1">
          {DAYS.map((day) => (
            <div key={day} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={schedule[day]?.isWorkday ?? false}
                onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], isWorkday: e.target.checked } }))}
                className="rounded"
              />
              <span className="w-24 capitalize text-gray-600">{day}</span>
              <Input
                type="time"
                value={schedule[day]?.start ?? '08:00'}
                onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], start: e.target.value } }))}
                className="h-8 w-28"
                disabled={!schedule[day]?.isWorkday}
              />
              <span className="text-gray-400">–</span>
              <Input
                type="time"
                value={schedule[day]?.end ?? '17:00'}
                onChange={(e) => setSchedule((s) => ({ ...s, [day]: { ...s[day], end: e.target.value } }))}
                className="h-8 w-28"
                disabled={!schedule[day]?.isWorkday}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Branches</h2>
        <Button onClick={() => { setForm(defaultForm); setSchedule(defaultSchedule); setCreateOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />
          Add Branch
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
                  <TableHeaderCell>Address</TableHeaderCell>
                  <TableHeaderCell>Location Method</TableHeaderCell>
                  <TableHeaderCell>Employees</TableHeaderCell>
                  <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {branches.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-gray-400 py-8">
                      No branches found
                    </TableCell>
                  </TableRow>
                ) : (
                  branches.map((branch) => (
                    <TableRow key={branch.id} className="cursor-pointer" onClick={() => openEdit(branch)}>
                      <TableCell className="font-medium">{branch.name}</TableCell>
                      <TableCell className="text-gray-500 text-xs">{branch.address}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="uppercase text-xs">
                          {branch.locationMethod}
                        </Badge>
                      </TableCell>
                      <TableCell>{branch.employeeCount ?? '—'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <Button variant="ghost" size="sm" onClick={() => openEdit(branch)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setDeleteId(branch.id)}>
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
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add Branch" className="max-w-2xl">
        <div className="overflow-y-auto max-h-[60vh]">
          {BranchForm}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button onClick={handleCreate} disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating...' : 'Create Branch'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editBranch} onClose={() => setEditBranch(null)} title={`Edit: ${editBranch?.name}`} className="max-w-2xl">
        <div className="overflow-y-auto max-h-[60vh] space-y-6">
          {BranchForm}

          {/* WiFi Config */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">
              <Wifi className="h-4 w-4" /> WiFi Configurations
            </p>
            <div className="space-y-2">
              {wifiConfigs.map((wifi, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm bg-gray-50 rounded px-3 py-2">
                  <Wifi className="h-3 w-3 text-gray-400" />
                  <span className="flex-1">{wifi.ssid}</span>
                  {wifi.bssid && <span className="text-gray-400 text-xs">{wifi.bssid}</span>}
                  <button onClick={() => removeWifi(idx)} className="text-red-400 hover:text-red-600">
                    <WifiOff className="h-3 w-3" />
                  </button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input
                  placeholder="SSID"
                  value={newWifi.ssid}
                  onChange={(e) => setNewWifi({ ...newWifi, ssid: e.target.value })}
                  className="h-8 text-sm"
                />
                <Input
                  placeholder="BSSID (optional)"
                  value={newWifi.bssid}
                  onChange={(e) => setNewWifi({ ...newWifi, bssid: e.target.value })}
                  className="h-8 text-sm"
                />
                <Button size="sm" variant="outline" onClick={addWifi}>Add</Button>
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditBranch(null)}>Cancel</Button>
          <Button onClick={handleUpdate} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Branch">
        <p className="text-gray-600">Are you sure you want to delete this branch? This action cannot be undone.</p>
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
