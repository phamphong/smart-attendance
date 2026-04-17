import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableHeaderCell,
} from '@/components/ui/table';
import { Trophy, Medal } from 'lucide-react';

interface Branch {
  id: string;
  name: string;
}

interface EmployeeRanking {
  position: number;
  userId: string;
  name: string;
  onTimeStreak: number;
  fullTimeStreak: number;
  score: number;
}

interface BranchRanking {
  position: number;
  branchId: string;
  branchName: string;
  avgScore: number;
  totalEmployees: number;
}

function PositionIcon({ pos }: { pos: number }) {
  if (pos === 1) return <Trophy className="h-4 w-4 text-yellow-500 inline mr-1" />;
  if (pos === 2) return <Medal className="h-4 w-4 text-gray-400 inline mr-1" />;
  if (pos === 3) return <Medal className="h-4 w-4 text-amber-600 inline mr-1" />;
  return null;
}

export function LeaderboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [tab, setTab] = useState<'branch' | 'system'>('branch');
  const [branchId, setBranchId] = useState(user?.branchId ?? '');
  const [period, setPeriod] = useState<'week' | 'month'>('month');

  const { data: branches = [] } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: () => api.get('/branches'),
  });

  const { data: employees = [], isLoading: loadingBranch } = useQuery<
    EmployeeRanking[]
  >({
    queryKey: ['leaderboard-branch', branchId, period],
    queryFn: () =>
      api.get(`/leaderboard/branch/${branchId}?period=${period}`),
    enabled: tab === 'branch' && !!branchId,
  });

  const { data: branchRankings = [], isLoading: loadingSystem } = useQuery<
    BranchRanking[]
  >({
    queryKey: ['leaderboard-system', period],
    queryFn: () => api.get(`/leaderboard/system?period=${period}`),
    enabled: tab === 'system' && isAdmin,
  });

  const isLoading = tab === 'branch' ? loadingBranch : loadingSystem;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Leaderboard</h2>
        <Select value={period} onChange={(e) => setPeriod(e.target.value as 'week' | 'month')} className="w-40">
          <option value="week">Current Week</option>
          <option value="month">Current Month</option>
        </Select>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        <button
          onClick={() => setTab('branch')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'branch' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
        >
          Branch Rankings
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab('system')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              tab === 'system' ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            System Rankings
          </button>
        )}
      </div>

      {/* Branch selector for branch tab */}
      {tab === 'branch' && (
        <Select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-48">
          <option value="">Select a branch</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      )}

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-gray-400">Loading...</div>
          ) : tab === 'branch' ? (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell className="w-16">#</TableHeaderCell>
                  <TableHeaderCell>Employee</TableHeaderCell>
                  <TableHeaderCell>On-Time Streak</TableHeaderCell>
                  <TableHeaderCell>Full-Time Streak</TableHeaderCell>
                  <TableHeaderCell>Score</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {employees.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-gray-400 py-8">
                      {branchId ? 'No rankings available' : 'Select a branch to view rankings'}
                    </TableCell>
                  </TableRow>
                ) : (
                  employees.map((emp) => (
                    <TableRow key={emp.userId} className={emp.position <= 3 ? 'bg-yellow-50/30' : ''}>
                      <TableCell className="font-bold text-gray-700">
                        <PositionIcon pos={emp.position} />
                        {emp.position}
                      </TableCell>
                      <TableCell className="font-medium">{emp.name}</TableCell>
                      <TableCell>
                        <Badge variant="success">{emp.onTimeStreak} days</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="default">{emp.fullTimeStreak} days</Badge>
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold text-blue-600">{emp.score.toFixed(1)}</span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeaderCell className="w-16">#</TableHeaderCell>
                  <TableHeaderCell>Branch</TableHeaderCell>
                  <TableHeaderCell>Avg Score</TableHeaderCell>
                  <TableHeaderCell>Total Employees</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {branchRankings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-gray-400 py-8">
                      No rankings available
                    </TableCell>
                  </TableRow>
                ) : (
                  branchRankings.map((b) => (
                    <TableRow key={b.branchId} className={b.position <= 3 ? 'bg-yellow-50/30' : ''}>
                      <TableCell className="font-bold text-gray-700">
                        <PositionIcon pos={b.position} />
                        {b.position}
                      </TableCell>
                      <TableCell className="font-medium">{b.branchName}</TableCell>
                      <TableCell>
                        <span className="font-semibold text-blue-600">{b.avgScore.toFixed(1)}</span>
                      </TableCell>
                      <TableCell className="text-gray-500">{b.totalEmployees}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
