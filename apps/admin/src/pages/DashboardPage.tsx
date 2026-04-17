import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { StatCard } from '@/components/dashboard/StatCard';
import { TrendChart } from '@/components/dashboard/TrendChart';
import { BranchComparison } from '@/components/dashboard/BranchComparison';
import { TopBranches } from '@/components/dashboard/TopBranches';
import { LeaderboardPreview } from '@/components/dashboard/LeaderboardPreview';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
} from '@/components/ui/table';

interface TodaySummary {
  totalEmployees: number;
  present: number;
  late: number;
  absent: number;
  onLeave: number;
  onTimeRate: number;
}

interface TodayEmployee {
  userId: string;
  name: string;
  checkInTime?: string;
  status: 'present' | 'late' | 'absent' | 'leave';
}

function statusVariant(status: string): 'success' | 'warning' | 'destructive' | 'outline' | 'default' {
  if (status === 'present') return 'success';
  if (status === 'late') return 'warning';
  if (status === 'absent') return 'destructive';
  if (status === 'leave') return 'default';
  return 'outline';
}

function ManagerDashboard({ branchId }: { branchId: string }) {
  const params = new URLSearchParams({ branchId });
  const { data: summary, isLoading } = useQuery<TodaySummary>({
    queryKey: ['dashboard-summary', branchId],
    queryFn: () => api.get(`/dashboard/today-summary?${params.toString()}`),
  });

  // Today's employees list: pull today's attendance and the branch's users,
  // then merge so we can display names alongside check-in times.
  const today = new Date().toISOString().split('T')[0];

  const { data: records = [], isLoading: recLoading } = useQuery<
    Array<{
      userId: string;
      checkInAt: string;
      status: 'on_time' | 'late' | 'early_leave' | 'absent';
    }>
  >({
    queryKey: ['attendance-today', branchId, today],
    queryFn: () =>
      api.get(`/attendance?date=${today}&branchId=${branchId}`),
  });

  const { data: users = [], isLoading: usersLoading } = useQuery<
    Array<{ id: string; name: string }>
  >({
    queryKey: ['users-by-branch', branchId],
    queryFn: () => api.get(`/users?branchId=${branchId}`),
  });

  const empLoading = recLoading || usersLoading;

  const employees: TodayEmployee[] = React.useMemo(() => {
    const userMap = new Map(users.map((u) => [u.id, u.name]));
    return records.map((r) => ({
      userId: r.userId,
      name: userMap.get(r.userId) ?? r.userId,
      checkInTime: r.checkInAt
        ? new Date(r.checkInAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })
        : undefined,
      status:
        r.status === 'on_time' || r.status === 'early_leave'
          ? 'present'
          : r.status === 'late'
            ? 'late'
            : 'absent',
    }));
  }, [records, users]);

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <StatCard
          label="Present"
          value={summary?.present}
          sub={`of ${summary?.totalEmployees ?? '?'} total`}
          colorClass="text-green-600"
          isLoading={isLoading}
        />
        <StatCard
          label="Late"
          value={summary?.late}
          colorClass="text-yellow-600"
          isLoading={isLoading}
        />
        <StatCard
          label="Absent"
          value={summary?.absent}
          colorClass="text-red-600"
          isLoading={isLoading}
        />
        <StatCard
          label="On Leave"
          value={summary?.onLeave}
          colorClass="text-blue-600"
          isLoading={isLoading}
        />
      </div>

      {/* Trend */}
      <TrendChart branchId={branchId} />

      {/* Today's Employee List */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold">Today's Attendance</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {empLoading ? (
            <div className="p-8 text-center text-gray-400 text-sm">Loading...</div>
          ) : employees.length === 0 ? (
            <div className="p-8 text-center text-gray-400 text-sm">No data for today</div>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Employee</TableHeaderCell>
                  <TableHeaderCell>Check-In</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {employees.map((emp) => (
                  <TableRow key={emp.userId}>
                    <TableCell className="font-medium">{emp.name}</TableCell>
                    <TableCell className="text-gray-500 text-sm">
                      {emp.checkInTime ?? '—'}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(emp.status)} className="capitalize">
                        {emp.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <LeaderboardPreview branchId={branchId} />
    </div>
  );
}

function AdminDashboard() {
  const { data: summary, isLoading } = useQuery<TodaySummary>({
    queryKey: ['dashboard-summary'],
    queryFn: () => api.get('/dashboard/today-summary'),
  });

  return (
    <div className="space-y-6">
      {/* Stat Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
        <StatCard
          label="Total Employees"
          value={summary?.totalEmployees}
          isLoading={isLoading}
        />
        <StatCard
          label="Present"
          value={summary?.present}
          colorClass="text-green-600"
          isLoading={isLoading}
        />
        <StatCard
          label="Late"
          value={summary?.late}
          colorClass="text-yellow-600"
          isLoading={isLoading}
        />
        <StatCard
          label="Absent"
          value={summary?.absent}
          colorClass="text-red-600"
          isLoading={isLoading}
        />
        <StatCard
          label="On Time Rate"
          value={summary ? `${summary.onTimeRate.toFixed(0)}%` : undefined}
          colorClass="text-blue-600"
          isLoading={isLoading}
        />
      </div>

      {/* Trend Chart — full width */}
      <TrendChart />

      {/* Branch Comparison + Top Branches side by side */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <BranchComparison />
        <TopBranches />
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const isManager = user?.role === 'manager';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.name}
        </h2>
        <p className="text-gray-500 mt-1">
          {isManager ? 'Your branch overview for today.' : "Here's what's happening across all branches today."}
        </p>
      </div>

      {isManager && user?.branchId ? (
        <ManagerDashboard branchId={user.branchId} />
      ) : (
        <AdminDashboard />
      )}
    </div>
  );
}
