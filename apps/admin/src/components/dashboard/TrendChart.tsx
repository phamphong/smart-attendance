import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface TrendPoint {
  date: string;
  present: number;
  late: number;
  absent: number;
  total: number;
}

interface TrendChartProps {
  branchId?: string;
}

export function TrendChart({ branchId }: TrendChartProps) {
  const [period, setPeriod] = useState<'week' | 'month'>('week');

  const params = new URLSearchParams({ period });
  if (branchId) params.set('branchId', branchId);

  const { data = [], isLoading } = useQuery<TrendPoint[]>({
    queryKey: ['dashboard-trend', period, branchId],
    queryFn: () => api.get(`/dashboard/trend?${params.toString()}`),
  });
  console.log(data)
  const maxVal = data.length > 0 ? Math.max(...data.map((d) => d.total || 1)) : 1;

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en', { month: 'short', day: 'numeric' });
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold">Attendance Trend</CardTitle>
          <div className="flex gap-1 text-sm">
            {(['week', 'month'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-md transition-colors ${
                  period === p
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-500 hover:bg-gray-100'
                }`}
              >
                {p === 'week' ? 'Week' : 'Month'}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-40 flex items-center justify-center text-gray-400 text-sm">
            Loading...
          </div>
        ) : data.length === 0 ? (
          <div className="h-40 flex items-center justify-center text-gray-400 text-sm">
            No data available
          </div>
        ) : (
          <div className="space-y-2">
            {/* Legend */}
            <div className="flex gap-4 text-xs text-gray-500 mb-3">
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded-sm bg-green-500" /> Present
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded-sm bg-yellow-400" /> Late
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded-sm bg-red-400" /> Absent
              </span>
            </div>

            {/* Bars */}
            <div className="flex items-end gap-1 h-36">
              {data.map((point) => {
                const totalH = (point.total / maxVal) * 100;
                const presentPct = point.total > 0 ? (point.present / point.total) * 100 : 0;
                const latePct = point.total > 0 ? (point.late / point.total) * 100 : 0;
                const absentPct = point.total > 0 ? (point.absent / point.total) * 100 : 0;

                return (
                  <div key={point.date} className="flex-1 flex flex-col items-center gap-1 group">
                    <div className="w-full flex flex-col justify-end" style={{ height: '120px' }}>
                      <div
                        className="w-full flex flex-col rounded-t overflow-hidden"
                        style={{ height: `${totalH}%` }}
                        title={`${formatDate(point.date)}: ${point.present} present, ${point.late} late, ${point.absent} absent`}
                      >
                        <div style={{ height: `${absentPct}%` }} className="bg-red-400 w-full" />
                        <div style={{ height: `${latePct}%` }} className="bg-yellow-400 w-full" />
                        <div style={{ height: `${presentPct}%` }} className="bg-green-500 w-full" />
                      </div>
                    </div>
                    <span className="text-xs text-gray-400 whitespace-nowrap">
                      {formatDate(point.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
