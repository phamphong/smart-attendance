import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type LeaveType = 'annual' | 'sick' | 'personal' | 'unpaid';
type LeaveStatus = 'pending' | 'approved' | 'rejected';

interface LeaveBalanceEntry {
  total: number | null;
  used: number;
  remaining: number | null;
}

interface LeaveBalance {
  annual: LeaveBalanceEntry;
  sick: LeaveBalanceEntry;
  personal: LeaveBalanceEntry;
  unpaid: LeaveBalanceEntry;
}

interface LeaveRequest {
  id: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
}

interface CreateLeavePayload {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  annual: 'Annual',
  sick: 'Sick',
  personal: 'Personal',
  unpaid: 'Unpaid',
};

const LEAVE_TYPES: LeaveType[] = ['annual', 'sick', 'personal', 'unpaid'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayString(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function statusStyle(status: LeaveStatus): { color: string; bg: string } {
  switch (status) {
    case 'approved': return { color: '#10b981', bg: '#D1FAE5' };
    case 'rejected': return { color: '#ef4444', bg: '#FEE2E2' };
    default:         return { color: '#f59e0b', bg: '#FEF3C7' };
  }
}

function formatDateRange(start: string, end: string): string {
  const s = new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const e = new Date(end).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  return `${s} – ${e}`;
}

// ─── Leave Balance Card ────────────────────────────────────────────────────────

function BalanceCard({ balance, isLoading }: { balance?: LeaveBalance; isLoading: boolean }) {
  return (
    <View className="bg-white rounded-2xl p-5 mb-4 shadow-sm">
      <Text className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-4">
        Leave Balance
      </Text>
      {isLoading ? (
        <ActivityIndicator color="#2563EB" style={{ marginVertical: 12 }} />
      ) : (
        <View className="flex-row justify-around">
          {(['annual', 'sick', 'personal'] as (keyof LeaveBalance)[]).map((key) => {
            const entry = balance?.[key];
            const remaining = entry?.remaining ?? 0;
            const total = entry?.total ?? 0;
            return (
              <View key={key} className="items-center">
                <Text className="text-4xl font-extrabold text-emerald-500">{remaining}</Text>
                <Text className="text-xs text-gray-400 -mt-0.5">/ {total}</Text>
                <Text className="text-xs font-semibold text-gray-700 mt-1">{LEAVE_TYPE_LABELS[key as LeaveType]}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

// ─── Create Leave Modal ────────────────────────────────────────────────────────

function CreateLeaveModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [type, setType] = useState<LeaveType>('annual');
  const [startDate, setStartDate] = useState(todayString());
  const [endDate, setEndDate] = useState(todayString());
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: (payload: CreateLeavePayload) => api.post('/api/leaves', payload),
    onSuccess: () => {
      Alert.alert('Success', 'Leave request submitted.');
      queryClient.invalidateQueries({ queryKey: ['leave-requests'] });
      queryClient.invalidateQueries({ queryKey: ['leave-balance'] });
      handleClose();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to submit leave request';
      Alert.alert('Error', msg);
    },
  });

  function handleClose() {
    setType('annual');
    setStartDate(todayString());
    setEndDate(todayString());
    setReason('');
    onClose();
  }

  function handleSubmit() {
    if (!startDate || !endDate) {
      Alert.alert('Validation', 'Please enter start and end dates.');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Validation', 'Reason is required.');
      return;
    }
    mutation.mutate({ type, startDate, endDate, reason: reason.trim() });
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View className="flex-1 bg-gray-50">
        {/* Header */}
        <View className="flex-row items-center justify-between p-4 pt-5 bg-white border-b border-gray-200">
          <TouchableOpacity onPress={handleClose} style={{ width: 70 }}>
            <Text className="text-blue-600 text-base">Cancel</Text>
          </TouchableOpacity>
          <Text className="text-[17px] font-bold text-gray-900">Request Leave</Text>
          <View style={{ width: 70 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">

          {/* Leave type picker */}
          <Text className="text-sm font-semibold text-gray-700 mb-2">Leave Type</Text>
          <View className="flex-row flex-wrap gap-2 mb-[18px]">
            {LEAVE_TYPES.map((t) => (
              <TouchableOpacity
                key={t}
                className={`px-3.5 py-2 rounded-full border ${type === t ? 'bg-blue-500 border-blue-500' : 'bg-white border-gray-300'}`}
                onPress={() => setType(t)}
                activeOpacity={0.75}
              >
                <Text className={`text-sm font-semibold ${type === t ? 'text-white' : 'text-gray-500'}`}>
                  {LEAVE_TYPE_LABELS[t]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Start date */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">Start Date (YYYY-MM-DD)</Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* End date */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">End Date (YYYY-MM-DD)</Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              value={endDate}
              onChangeText={setEndDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Reason */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">
              Reason <Text className="text-red-500">*</Text>
            </Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              style={{ height: 100, paddingTop: 12 }}
              value={reason}
              onChangeText={setReason}
              placeholder="Describe the reason for your leave..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          <TouchableOpacity
            className={`bg-blue-500 rounded-xl p-4 items-center mt-2 shadow-sm ${mutation.isPending ? 'opacity-60' : ''}`}
            onPress={handleSubmit}
            disabled={mutation.isPending}
            activeOpacity={0.8}
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white text-base font-bold">Submit Leave Request</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Main Screen ─────────────────────────────────────────────────────────────

export default function LeaveScreen() {
  const [showCreate, setShowCreate] = useState(false);

  const { data: balance, isLoading: balanceLoading } = useQuery<LeaveBalance>({
    queryKey: ['leave-balance'],
    queryFn: () => api.get<LeaveBalance>('/api/leaves/balance'),
  });

  const { data: requests, isLoading: requestsLoading, isError } = useQuery<LeaveRequest[]>({
    queryKey: ['leave-requests'],
    queryFn: () => api.get<LeaveRequest[]>('/api/leaves/me'),
  });

  return (
    <SafeAreaView className="flex-1 bg-gray-100" edges={['bottom']}>
      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}

        ListHeaderComponent={
          <>
            {/* Balance card */}
            <BalanceCard balance={balance} isLoading={balanceLoading} />

            {/* Create leave button */}
            <TouchableOpacity
              className="bg-blue-500 rounded-xl p-3.5 items-center mb-5 shadow-sm flex-row justify-center gap-2"
              onPress={() => setShowCreate(true)}
              activeOpacity={0.8}
            >
              <Plus size={18} color="#FFFFFF" />
              <Text className="text-white text-[15px] font-bold">Request Leave</Text>
            </TouchableOpacity>

            <Text className="text-sm font-semibold text-gray-500 uppercase tracking-[0.5px] mb-3">
              Leave Requests
            </Text>

            {requestsLoading && (
              <View className="py-5 items-center">
                <ActivityIndicator color="#2563EB" />
              </View>
            )}
            {isError && (
              <Text className="text-red-500 text-sm text-center mb-3">Failed to load leave requests.</Text>
            )}
          </>
        }

        ListEmptyComponent={
          !requestsLoading && !isError ? (
            <Text className="text-center text-gray-400 mt-5 text-[15px]">No leave requests yet.</Text>
          ) : null
        }

        renderItem={({ item }) => {
          const st = statusStyle(item.status);
          return (
            <View className="bg-white rounded-xl p-4 mb-2.5 shadow-sm">
              <View className="flex-row justify-between items-center mb-2">
                <View className="bg-blue-50 px-2.5 py-1 rounded-lg">
                  <Text className="text-xs font-bold text-blue-500">{LEAVE_TYPE_LABELS[item.type]}</Text>
                </View>
                <View
                  style={{ backgroundColor: st.bg }}
                  className="px-2.5 py-1 rounded-xl"
                >
                  <Text className="text-xs font-semibold" style={{ color: st.color }}>
                    {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                  </Text>
                </View>
              </View>
              <Text className="text-sm text-gray-700 font-medium mb-1">{formatDateRange(item.startDate, item.endDate)}</Text>
              <Text className="text-sm text-gray-500" numberOfLines={2}>{item.reason}</Text>
            </View>
          );
        }}
      />

      <CreateLeaveModal visible={showCreate} onClose={() => setShowCreate(false)} />
    </SafeAreaView>
  );
}
