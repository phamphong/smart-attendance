import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ManualAttendancePayload {
  date: string;        // YYYY-MM-DD
  checkInTime: string; // HH:MM
  checkOutTime: string; // HH:MM
  reason: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function todayString(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
}

function isValidTime(s: string): boolean {
  return /^\d{2}:\d{2}$/.test(s);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ManualAttendanceForm({ visible, onClose }: Props) {
  const queryClient = useQueryClient();

  const [date, setDate] = useState(todayString());
  const [checkIn, setCheckIn] = useState('09:00');
  const [checkOut, setCheckOut] = useState('18:00');
  const [reason, setReason] = useState('');

  const mutation = useMutation({
    mutationFn: (payload: ManualAttendancePayload) =>
      api.post('/api/attendance/manual', payload),
    onSuccess: () => {
      Alert.alert('Success', 'Manual attendance submitted successfully.');
      queryClient.invalidateQueries({ queryKey: ['attendance-history'] });
      handleClose();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Submission failed';
      Alert.alert('Error', msg);
    },
  });

  function handleClose() {
    setDate(todayString());
    setCheckIn('09:00');
    setCheckOut('18:00');
    setReason('');
    onClose();
  }

  function handleSubmit() {
    if (!isValidDate(date)) {
      Alert.alert('Validation', 'Please enter a valid date (YYYY-MM-DD).');
      return;
    }
    if (!isValidTime(checkIn)) {
      Alert.alert('Validation', 'Please enter a valid check-in time (HH:MM).');
      return;
    }
    if (!isValidTime(checkOut)) {
      Alert.alert('Validation', 'Please enter a valid check-out time (HH:MM).');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Validation', 'Reason is required.');
      return;
    }
    mutation.mutate({ date, checkInTime: checkIn, checkOutTime: checkOut, reason: reason.trim() });
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={handleClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Manual Attendance</Text>
          <View style={styles.cancelBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <Text style={styles.subtitle}>Submit a manual attendance request for review</Text>

          {/* Date */}
          <View style={styles.field}>
            <Text style={styles.label}>Date (YYYY-MM-DD)</Text>
            <TextInput
              style={styles.input}
              value={date}
              onChangeText={setDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Check-in time */}
          <View style={styles.field}>
            <Text style={styles.label}>Check-in Time (HH:MM)</Text>
            <TextInput
              style={styles.input}
              value={checkIn}
              onChangeText={setCheckIn}
              placeholder="09:00"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Check-out time */}
          <View style={styles.field}>
            <Text style={styles.label}>Check-out Time (HH:MM)</Text>
            <TextInput
              style={styles.input}
              value={checkOut}
              onChangeText={setCheckOut}
              placeholder="18:00"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Reason */}
          <View style={styles.field}>
            <Text style={styles.label}>Reason <Text style={styles.required}>*</Text></Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={reason}
              onChangeText={setReason}
              placeholder="Explain why you are submitting manual attendance..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Submit */}
          <TouchableOpacity
            style={[styles.submitBtn, mutation.isPending && styles.submitDisabled]}
            onPress={handleSubmit}
            disabled={mutation.isPending}
            activeOpacity={0.8}
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.submitText}>Submit Request</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    paddingTop: 20,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  cancelBtn: { width: 70 },
  cancelText: { color: '#2563EB', fontSize: 16 },
  title: { fontSize: 17, fontWeight: '700', color: '#111827' },

  form: { padding: 20, paddingBottom: 40 },
  subtitle: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 24,
    lineHeight: 20,
  },

  field: { marginBottom: 18 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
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
  textArea: {
    height: 100,
    paddingTop: 12,
  },

  submitBtn: {
    backgroundColor: '#10b981',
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
