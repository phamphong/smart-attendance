import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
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
    <View style={styles.balanceCard}>
      <Text style={styles.sectionTitle}>Leave Balance</Text>
      {isLoading ? (
        <ActivityIndicator color="#2563EB" style={{ marginVertical: 12 }} />
      ) : (
        <View style={styles.balanceRow}>
          {(['annual', 'sick', 'personal'] as (keyof LeaveBalance)[]).map((key) => {
            const entry = balance?.[key];
            const remaining = entry?.remaining ?? 0;
            const total = entry?.total ?? 0;
            return (
              <View key={key} style={styles.balanceItem}>
                <Text style={styles.balanceCount}>{remaining}</Text>
                <Text style={styles.balanceOf}>/ {total}</Text>
                <Text style={styles.balanceType}>{LEAVE_TYPE_LABELS[key as LeaveType]}</Text>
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
      <View style={styles.modalContainer}>
        {/* Header */}
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={handleClose} style={styles.modalCancelWrap}>
            <Text style={styles.modalCancel}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Request Leave</Text>
          <View style={styles.modalCancelWrap} />
        </View>

        <ScrollView contentContainerStyle={styles.modalForm} keyboardShouldPersistTaps="handled">

          {/* Leave type picker */}
          <Text style={styles.fieldLabel}>Leave Type</Text>
          <View style={styles.typeRow}>
            {LEAVE_TYPES.map((t) => (
              <TouchableOpacity
                key={t}
                style={[styles.typeChip, type === t && styles.typeChipActive]}
                onPress={() => setType(t)}
                activeOpacity={0.75}
              >
                <Text style={[styles.typeChipText, type === t && styles.typeChipTextActive]}>
                  {LEAVE_TYPE_LABELS[t]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Start date */}
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Start Date (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* End date */}
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>End Date (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={endDate}
              onChangeText={setEndDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Reason */}
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Reason <Text style={styles.required}>*</Text></Text>
            <TextInput
              style={[styles.input, styles.textArea]}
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
            style={[styles.submitBtn, mutation.isPending && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={mutation.isPending}
            activeOpacity={0.8}
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Submit Leave Request</Text>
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
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}

        ListHeaderComponent={
          <>
            {/* Balance card */}
            <BalanceCard balance={balance} isLoading={balanceLoading} />

            {/* Create leave button */}
            <TouchableOpacity
              style={styles.createBtn}
              onPress={() => setShowCreate(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.createBtnText}>+ Request Leave</Text>
            </TouchableOpacity>

            <Text style={styles.sectionHeading}>Leave Requests</Text>

            {requestsLoading && (
              <View style={styles.center}>
                <ActivityIndicator color="#2563EB" />
              </View>
            )}
            {isError && (
              <Text style={styles.errorText}>Failed to load leave requests.</Text>
            )}
          </>
        }

        ListEmptyComponent={
          !requestsLoading && !isError ? (
            <Text style={styles.empty}>No leave requests yet.</Text>
          ) : null
        }

        renderItem={({ item }) => {
          const st = statusStyle(item.status);
          return (
            <View style={styles.leaveCard}>
              <View style={styles.leaveCardHeader}>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>{LEAVE_TYPE_LABELS[item.type]}</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                  <Text style={[styles.statusBadgeText, { color: st.color }]}>
                    {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                  </Text>
                </View>
              </View>
              <Text style={styles.leaveDates}>{formatDateRange(item.startDate, item.endDate)}</Text>
              <Text style={styles.leaveReason} numberOfLines={2}>{item.reason}</Text>
            </View>
          );
        }}
      />

      <CreateLeaveModal visible={showCreate} onClose={() => setShowCreate(false)} />
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F3F4F6' },
  list: { padding: 16, paddingBottom: 40 },
  center: { paddingVertical: 20, alignItems: 'center' },
  errorText: { color: '#ef4444', fontSize: 14, textAlign: 'center', marginBottom: 12 },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 20, fontSize: 15 },

  // Balance card
  balanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#9CA3AF',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 16,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  balanceItem: { alignItems: 'center' },
  balanceCount: { fontSize: 28, fontWeight: '800', color: '#10b981' },
  balanceOf: { fontSize: 12, color: '#9CA3AF', marginTop: -2 },
  balanceType: { fontSize: 12, fontWeight: '600', color: '#374151', marginTop: 4 },

  // Create button
  createBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  createBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  sectionHeading: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 12,
  },

  // Leave card
  leaveCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  leaveCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  typeBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  typeBadgeText: { fontSize: 12, fontWeight: '700', color: '#3b82f6' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusBadgeText: { fontSize: 12, fontWeight: '600' },
  leaveDates: { fontSize: 13, color: '#374151', fontWeight: '500', marginBottom: 4 },
  leaveReason: { fontSize: 13, color: '#6B7280' },

  // Modal
  modalContainer: { flex: 1, backgroundColor: '#F9FAFB' },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalCancelWrap: { width: 70 },
  modalCancel: { color: '#2563EB', fontSize: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  modalForm: { padding: 20, paddingBottom: 40 },

  fieldWrap: { marginBottom: 18 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  required: { color: '#EF4444' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    color: '#111827',
  },
  textArea: { height: 100, paddingTop: 12 },

  typeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
  },
  typeChipActive: {
    backgroundColor: '#3b82f6',
    borderColor: '#3b82f6',
  },
  typeChipText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  typeChipTextActive: { color: '#FFFFFF' },

  submitBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  submitDisabled: { opacity: 0.6 },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
