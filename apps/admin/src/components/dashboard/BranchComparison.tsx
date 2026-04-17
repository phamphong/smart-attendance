import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface BranchStat {
  branchId: string;
  branchName: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  onTimeRate: number;
}

export function BranchComparison() {
  const { data = [], isLoading } = useQuery<BranchStat[]>({
    queryKey: ['dashboard-branch-comparison'],
    queryFn: () => api.get('/dashboard/branch-comparison'),
  });

  const maxRate = data.length > 0 ? Math.max(...data.map((b) => b.onTimeRate), 1) : 100;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base font-semibold">Branch Comparison</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-8 bg-gray-100 animate-pulse rounded" />
            ))}
          </div>
        ) : data.length === 0 ? (
          <p className="text-sm text-gray-400 py-4 text-center">No data available</p>
        ) : (
          <div className="space-y-3">
            {data.map((branch) => (
              <div key={branch.branchId}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="font-medium text-gray-700 truncate max-w-[60%]">
                    {branch.branchName}
                  </span>
                  <span className="text-gray-500 text-xs">
                    {branch.onTimeRate.toFixed(0)}% on-time
                    {branch.total > 0 && (
                      <span className="ml-1 text-gray-400">
                        ({branch.present}/{branch.total})
                      </span>
                    )}
                  </span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2.5">
                  <div
                    className="h-2.5 rounded-full bg-blue-500 transition-all"
                    style={{ width: `${(branch.onTimeRate / maxRate) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
