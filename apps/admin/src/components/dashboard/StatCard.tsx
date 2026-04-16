import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/cn';

interface StatCardProps {
  label: string;
  value: number | string | undefined;
  sub?: string;
  colorClass?: string;
  isLoading?: boolean;
}

export function StatCard({ label, value, sub, colorClass = 'text-gray-900', isLoading }: StatCardProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-gray-500">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-9 w-16 bg-gray-100 animate-pulse rounded" />
        ) : (
          <>
            <p className={cn('text-3xl font-bold', colorClass)}>
              {value ?? '—'}
            </p>
            {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
