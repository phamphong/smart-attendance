import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trophy, Medal } from 'lucide-react';

interface EmployeeRanking {
  position: number;
  userId: string;
  name: string;
  onTimeStreak: number;
  score: number;
}

interface LeaderboardPreviewProps {
  branchId?: string;
}

function RankIcon({ pos }: { pos: number }) {
  if (pos === 1) return <Trophy className="h-4 w-4 text-yellow-500" />;
  if (pos === 2) return <Medal className="h-4 w-4 text-gray-400" />;
  if (pos === 3) return <Medal className="h-4 w-4 text-amber-600" />;
  return <span className="text-sm font-bold text-gray-400 w-4 text-center">{pos}</span>;
}

export function LeaderboardPreview({ branchId }: LeaderboardPreviewProps) {
  const params = new URLSearchParams({ period: 'month' });
  if (branchId) params.set('branchId', branchId);

  const { data, isLoading } = useQuery<{ employees?: EmployeeRanking[] }>({
    queryKey: ['leaderboard-preview', branchId],
    queryFn: () => api.get(`/leaderboard?${params.toString()}`),
    enabled: !!branchId,
  });

  const employees = (data?.employees ?? []).slice(0, 5);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">Top Employees</CardTitle>
      </CardHeader>
      <CardContent>
        {!branchId ? (
          <p className="text-sm text-gray-400 py-4 text-center">Select a branch to view rankings</p>
        ) : isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-8 bg-gray-100 animate-pulse rounded" />
            ))}
          </div>
        ) : employees.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">No data available</p>
        ) : (
          <ol className="space-y-2">
            {employees.map((emp) => (
              <li key={emp.userId} className="flex items-center gap-3">
                <RankIcon pos={emp.position} />
                <span className="flex-1 text-sm font-medium text-gray-700 truncate">{emp.name}</span>
                <Badge variant="success" className="text-xs">
                  {emp.onTimeStreak}d streak
                </Badge>
                <span className="text-xs font-semibold text-blue-600">{emp.score.toFixed(0)}</span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
