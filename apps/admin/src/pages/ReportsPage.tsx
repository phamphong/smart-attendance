import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';

export function ReportsPage() {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Reports</h2>
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-gray-400">
          <BarChart3 className="h-12 w-12 mb-3 text-gray-300" />
          <p className="text-lg font-medium">Reports coming soon</p>
          <p className="text-sm mt-1">Export and analytics features will be available here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
