import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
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
import { Pencil, Smartphone } from 'lucide-react';

interface Branch {
  id: string;
  name: string;
}

interface Employee {
  id: string;
  name: string;
  email: string;
  employeeCode: string;
  role: 'admin' | 'manager' | 'employee';
  branchId?: string;
  branch?: Branch;
  status: 'active' | 'inactive';
  deviceId?: string;
}

const statusVariant: Record<string, 'success' | 'destructive' | 'outline'> = {
  active: 'success',
  inactive: 'destructive',
};

const roleVariant: Record<string, 'default' | 'warning' | 'outline'> = {
  admin: 'default',
  manager: 'warning',
  employee: 'outline',
};

export function EmployeesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [filterBranch, setFilterBranch] = useState('');
  const [filterRole, setFilterRole] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [editEmployee, setEditEmployee] = useState<Employee | null>(null);
  const [form, setForm] = useState({ name: '', role: 'employee', branchId: '', status: 'active', employeeCode: '' });
  const [unbindConfirm, setUnbindConfirm] = useState<string | null>(null);

  const { data: employees = [], isLoading } = useQuery<Employee[]>({
    queryKey: ['employees'],
    queryFn: () => api.get('/users'),
  });

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: unknown }) => api.patch(`/users/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      setEditEmployee(null);
    },
  });

  const unbindMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/users/${id}/unbind-device`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['employees'] });
      setUnbindConfirm(null);
    },
  });

  const openEdit = (emp: Employee) => {
    setEditEmployee(emp);
    setForm({
      name: emp.name,
      role: emp.role,
      branchId: emp.branchId ?? '',
      status: emp.status,
      employeeCode: emp.employeeCode,
    });
  };

  const filtered = employees.filter((e) => {
    if (filterBranch && e.branchId !== filterBranch) return false;
    if (filterRole && e.role !== filterRole) return false;
    if (filterStatus && e.status !== filterStatus) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Employees</h2>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        {user?.role === 'admin' && (
          <Select value={filterBranch} onChange={(e) => setFilterBranch(e.target.value)} className="w-48">
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </Select>
        )}
        <Select value={filterRole} onChange={(e) => setFilterRole(e.target.value)} className="w-36">
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="manager">Manager</option>
          <option value="employee">Employee</option>
        </Select>
        <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-36">
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </Select>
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
                  <TableHeaderCell>Email</TableHeaderCell>
                  <TableHeaderCell>Code</TableHeaderCell>
                  <TableHeaderCell>Role</TableHeaderCell>
                  <TableHeaderCell>Branch</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                  <TableHeaderCell className="text-right">Actions</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-gray-400 py-8">
                      No employees found
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((emp) => (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium">{emp.name}</TableCell>
                      <TableCell className="text-gray-500 text-xs">{emp.email}</TableCell>
                      <TableCell className="text-gray-500 font-mono text-xs">{emp.employeeCode}</TableCell>
                      <TableCell>
                        <Badge variant={roleVariant[emp.role] ?? 'outline'} className="capitalize">
                          {emp.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-gray-500 text-sm">
                        {branches.find((b) => b.id === emp.branchId)?.name ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[emp.status] ?? 'outline'} className="capitalize">
                          {emp.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(emp)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editEmployee} onClose={() => setEditEmployee(null)} title={`Edit: ${editEmployee?.name}`} className="max-w-lg">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code</label>
            <Input value={form.employeeCode} onChange={(e) => setForm({ ...form, employeeCode: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="employee">Employee</option>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Branch</label>
            <Select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })}>
              <option value="">No Branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>

          {/* Device info */}
          <div className="border rounded-md p-3 bg-gray-50">
            <p className="text-sm font-medium text-gray-700 flex items-center gap-1 mb-2">
              <Smartphone className="h-4 w-4" /> Bound Device
            </p>
            {editEmployee?.deviceId ? (
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600 font-mono">{editEmployee.deviceId}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setUnbindConfirm(editEmployee.id)}
                >
                  Unbind
                </Button>
              </div>
            ) : (
              <p className="text-sm text-gray-400">No device bound</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditEmployee(null)}>Cancel</Button>
          <Button
            onClick={() => editEmployee && updateMutation.mutate({ id: editEmployee.id, data: form })}
            disabled={updateMutation.isPending}
          >
            {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Unbind confirm */}
      <Dialog open={!!unbindConfirm} onClose={() => setUnbindConfirm(null)} title="Unbind Device">
        <p className="text-gray-600">Are you sure you want to unbind this device? The employee will need to re-register their device.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => setUnbindConfirm(null)}>Cancel</Button>
          <Button
            variant="destructive"
            onClick={() => unbindConfirm && unbindMutation.mutate(unbindConfirm)}
            disabled={unbindMutation.isPending}
          >
            {unbindMutation.isPending ? 'Unbinding...' : 'Unbind'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
