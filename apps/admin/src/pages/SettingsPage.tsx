import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Settings } from 'lucide-react';

export function SettingsPage() {
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Settings</h2>
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-16 text-gray-400">
          <Settings className="h-12 w-12 mb-3 text-gray-300" />
          <p className="text-lg font-medium">Settings coming soon</p>
          <p className="text-sm mt-1">System configuration options will be available here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
