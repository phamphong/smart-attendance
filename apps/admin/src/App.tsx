import React, { useState } from 'react';
import { AuthProvider } from '@/providers/AuthProvider';
import { useAuth } from '@/hooks/useAuth';
import { LoginPage } from '@/pages/LoginPage';
import { AppLayout } from '@/components/layout/AppLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { BranchesPage } from '@/pages/BranchesPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { AttendancePage } from '@/pages/AttendancePage';
import { LeavePage } from '@/pages/LeavePage';
import { SpecialDaysPage } from '@/pages/SpecialDaysPage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

function AppContent() {
  const { user, isLoading } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const pages: Record<string, React.ReactNode> = {
    dashboard: <DashboardPage />,
    branches: <BranchesPage />,
    employees: <EmployeesPage />,
    attendance: <AttendancePage />,
    leave: <LeavePage />,
    'special-days': <SpecialDaysPage />,
    leaderboard: <LeaderboardPage />,
    reports: <ReportsPage />,
    settings: <SettingsPage />,
  };

  return (
    <AppLayout currentPage={currentPage} onNavigate={setCurrentPage}>
      {pages[currentPage] ?? (
        <div className="flex items-center justify-center h-64 text-gray-400">
          <p className="text-lg capitalize">{currentPage.replace(/-/g, ' ')} — coming soon</p>
        </div>
      )}
    </AppLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
