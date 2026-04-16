import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Trophy } from 'lucide-react';

interface TopBranch {
  rank: number;
  branchId: string;
  branchName: string;
  onTimeRate: number;
  totalEmployees: number;
}

export function TopBranches() {
  const { data = [], isLoading } = useQuery<TopBranch[]>({
    queryKey: ['dashboard-top-branches'],
    queryFn: () => api.get('/dashboard/top-branches'),
  });

  const rankColor = (rank: number) => {
    if (rank === 1) return 'text-yellow-500';
    if (rank === 2) return 'text-gray-400';
    if (rank === 3) return 'text-amber-600';
    return 'text-gray-500';
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Trophy className="h-4 w-4 text-yellow-500" />
          Top Branches
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-8 bg-gray-100 animate-pulse rounded" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">No data available</p>
        ) : (
          <ol className="space-y-2">
            {data.map((branch) => (
              <li key={branch.branchId} className="flex items-center gap-3">
                <span className={`text-lg font-bold w-6 text-center ${rankColor(branch.rank)}`}>
                  {branch.rank}
                </span>
                <span className="flex-1 text-sm font-medium text-gray-700 truncate">
                  {branch.branchName}
                </span>
                <Badge
                  variant={branch.onTimeRate >= 90 ? 'success' : branch.onTimeRate >= 70 ? 'warning' : 'destructive'}
                >
                  {branch.onTimeRate.toFixed(0)}%
                </Badge>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
