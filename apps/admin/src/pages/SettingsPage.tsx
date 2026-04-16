import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Bell, Mail, Smartphone, MessageSquare, Slack, Send } from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────

interface NotificationPreferences {
  push: boolean;
  inApp: boolean;
  email: boolean;
}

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

  const { data: prefs, isLoading } = useQuery<NotificationPreferences>({
    queryKey: ['notification-preferences'],
    queryFn: () => api.get('/notifications/preferences'),
  });

  const updateMutation = useMutation({
    mutationFn: (patch: Partial<NotificationPreferences>) =>
      api.patch<NotificationPreferences>('/notifications/preferences', patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ['notification-preferences'] });
      const prev = qc.getQueryData<NotificationPreferences>(['notification-preferences']);
      qc.setQueryData<NotificationPreferences>(['notification-preferences'], (old) =>
        old ? { ...old, ...patch } : old,
      );
      return { prev };
    },
    onError: (_err, _patch, ctx) => {
      if (ctx?.prev) {
        qc.setQueryData(['notification-preferences'], ctx.prev);
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notification-preferences'] }),
  });

  const toggle = (key: keyof NotificationPreferences) => {
    if (!prefs) return;
    updateMutation.mutate({ [key]: !prefs[key] });
  };

  const channels: { key: keyof NotificationPreferences; label: string; description: string; icon: React.ReactNode }[] = [
    {
      key: 'push',
      label: 'Push Notifications',
      description: 'Receive push notifications on your device for important updates.',
      icon: <Smartphone className="h-5 w-5 text-blue-500" />,
    },
    {
      key: 'inApp',
      label: 'In-App Notifications',
      description: 'Show notifications inside the admin portal.',
      icon: <Bell className="h-5 w-5 text-purple-500" />,
    },
    {
      key: 'email',
      label: 'Email Notifications',
      description: 'Send notifications to your registered email address.',
      icon: <Mail className="h-5 w-5 text-green-500" />,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold">Notification Preferences</CardTitle>
        <p className="text-sm text-gray-500 mt-0.5">
          Choose how you want to be notified about attendance events and reports.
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
          <div className="divide-y divide-gray-100">
            {channels.map((ch) => (
              <div key={ch.key} className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5">{ch.icon}</span>
                  <div>
                    <p className="text-sm font-medium text-gray-800">{ch.label}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{ch.description}</p>
                  </div>
                </div>
                <Toggle
                  checked={prefs?.[ch.key] ?? false}
                  onChange={() => toggle(ch.key)}
                  disabled={updateMutation.isPending}
                />
              </div>
            ))}
          </div>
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
