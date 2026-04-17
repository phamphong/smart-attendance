import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bell, Mail, Smartphone, MessageSquare, Slack, Send } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

type NotificationType =
  | 'checkin_reminder'
  | 'checkout_reminder'
  | 'late_alert'
  | 'leave_status'
  | 'overtime'
  | 'streak_milestone'
  | 'report';

type ChannelKey = 'pushEnabled' | 'inAppEnabled' | 'emailEnabled';

interface PreferenceRow {
  id: string;
  userId: string;
  notificationType: NotificationType;
  pushEnabled: boolean;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  checkin_reminder: 'Check-in Reminder',
  checkout_reminder: 'Check-out Reminder',
  late_alert: 'Late Alert',
  leave_status: 'Leave Status',
  overtime: 'Overtime',
  streak_milestone: 'Streak Milestone',
  report: 'Report',
};

const CHANNEL_META: Array<{
  key: ChannelKey;
  label: string;
  icon: React.ReactNode;
}> = [
  { key: 'pushEnabled', label: 'Push', icon: <Smartphone className="h-4 w-4 text-blue-500" /> },
  { key: 'inAppEnabled', label: 'In-App', icon: <Bell className="h-4 w-4 text-purple-500" /> },
  { key: 'emailEnabled', label: 'Email', icon: <Mail className="h-4 w-4 text-green-500" /> },
];

// ─── Toggle Switch ────────────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-blue-600' : 'bg-gray-200'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

// ─── Notification Preferences Section ────────────────────────────────────────

function NotificationPreferencesSection() {
  const qc = useQueryClient();

  // BE returns an array of per-type PreferenceRow; one row per NotificationType.
  const { data: rows = [], isLoading } = useQuery<PreferenceRow[]>({
    queryKey: ['notification-preferences'],
    queryFn: () => api.get('/notifications/preferences'),
  });

  const rowByType = React.useMemo(() => {
    const map = new Map<NotificationType, PreferenceRow>();
    for (const row of rows) map.set(row.notificationType, row);
    return map;
  }, [rows]);

  // PATCH takes one type at a time: { type, pushEnabled?, inAppEnabled?, emailEnabled? }
  const updateMutation = useMutation({
    mutationFn: (body: { type: NotificationType } & Partial<Record<ChannelKey, boolean>>) =>
      api.patch('/notifications/preferences', body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: ['notification-preferences'] });
      const prev = qc.getQueryData<PreferenceRow[]>(['notification-preferences']) ?? [];
      qc.setQueryData<PreferenceRow[]>(
        ['notification-preferences'],
        prev.map((r) => (r.notificationType === body.type ? { ...r, ...body } : r)),
      );
      return { prev };
    },
    onError: (_err, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData(['notification-preferences'], ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notification-preferences'] }),
  });

  const toggle = (type: NotificationType, channel: ChannelKey) => {
    const row = rowByType.get(type);
    if (!row) return;
    updateMutation.mutate({ type, [channel]: !row[channel] } as {
      type: NotificationType;
    } & Partial<Record<ChannelKey, boolean>>);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Notification Preferences</CardTitle>
        <p className="text-sm text-gray-500 mt-0.5">
          Configure which channels deliver each notification type.
        </p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 bg-gray-100 animate-pulse rounded" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-[1fr,auto,auto,auto] gap-3 items-center pb-2 mb-2 border-b border-gray-100">
              <div />
              {CHANNEL_META.map((c) => (
                <div key={c.key} className="flex flex-col items-center gap-1 min-w-[64px]">
                  {c.icon}
                  <span className="text-xs text-gray-500">{c.label}</span>
                </div>
              ))}
            </div>
            {(Object.keys(NOTIFICATION_LABELS) as NotificationType[]).map((type) => {
              const row = rowByType.get(type);
              return (
                <div
                  key={type}
                  className="grid grid-cols-[1fr,auto,auto,auto] gap-3 items-center py-3 border-b border-gray-100 last:border-b-0"
                >
                  <span className="text-sm text-gray-800">{NOTIFICATION_LABELS[type]}</span>
                  {CHANNEL_META.map((c) => (
                    <div key={c.key} className="flex justify-center min-w-[64px]">
                      <Toggle
                        checked={row?.[c.key] ?? false}
                        onChange={() => toggle(type, c.key)}
                        disabled={updateMutation.isPending}
                      />
                    </div>
                  ))}
                </div>
              );
            })}
          </>
        )}
        {updateMutation.isError && (
          <p className="text-sm text-red-500 mt-3">
            Failed to save preferences. Please try again.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Channel Configuration Section ───────────────────────────────────────────

interface ChannelConfig {
  key: string;
  label: string;
  description: string;
  placeholder: string;
  icon: React.ReactNode;
  badge: string;
}

const CHANNEL_CONFIGS: ChannelConfig[] = [
  {
    key: 'email',
    label: 'Email (SMTP)',
    description: 'Configure your SMTP server to send report emails and alerts.',
    placeholder: 'smtp.yourcompany.com:587',
    icon: <Mail className="h-5 w-5 text-gray-400" />,
    badge: 'Configure in server settings',
  },
  {
    key: 'slack',
    label: 'Slack Webhook',
    description: 'Post attendance summaries and alerts to a Slack channel.',
    placeholder: 'https://hooks.slack.com/services/...',
    icon: <Slack className="h-5 w-5 text-gray-400" />,
    badge: 'Configure in server settings',
  },
  {
    key: 'telegram',
    label: 'Telegram Bot',
    description: 'Send notifications via a Telegram bot to your team.',
    placeholder: 'Bot token + Chat ID',
    icon: <Send className="h-5 w-5 text-gray-400" />,
    badge: 'Configure in server settings',
  },
];

function ChannelConfigSection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Channel Configuration</CardTitle>
        <p className="text-sm text-gray-500 mt-0.5">
          Integration channels are configured via environment variables on the server.
        </p>
      </CardHeader>
      <CardContent>
        <div className="divide-y divide-gray-100">
          {CHANNEL_CONFIGS.map((ch) => (
            <div key={ch.key} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
              <span className="mt-0.5">{ch.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-gray-800">{ch.label}</p>
                  <Badge variant="outline" className="text-xs">{ch.badge}</Badge>
                </div>
                <p className="text-xs text-gray-500 mt-0.5">{ch.description}</p>
                <p className="text-xs text-gray-300 font-mono mt-1">{ch.placeholder}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export function SettingsPage() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-900">Settings</h2>

      <NotificationPreferencesSection />
      <ChannelConfigSection />
    </div>
  );
}
