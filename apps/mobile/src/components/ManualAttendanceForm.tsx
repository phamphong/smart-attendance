import { useMutation, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Modal,
  ScrollView,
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
      <View className="flex-1 bg-gray-50">
        {/* Header */}
        <View className="flex-row items-center justify-between p-4 pt-5 bg-white border-b border-gray-200">
          <TouchableOpacity onPress={handleClose} style={{ width: 70 }}>
            <Text className="text-blue-600 text-base">Cancel</Text>
          </TouchableOpacity>
          <Text className="text-[17px] font-bold text-gray-900">Manual Attendance</Text>
          <View style={{ width: 70 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text className="text-sm text-gray-500 mb-6 leading-5">
            Submit a manual attendance request for review
          </Text>

          {/* Date */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">Date (YYYY-MM-DD)</Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              value={date}
              onChangeText={setDate}
              placeholder="2026-04-15"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Check-in time */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">Check-in Time (HH:MM)</Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              value={checkIn}
              onChangeText={setCheckIn}
              placeholder="09:00"
              placeholderTextColor="#9CA3AF"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
            />
          </View>

          {/* Check-out time */}
          <View className="mb-[18px]">
            <Text className="text-sm font-semibold text-gray-700 mb-2">Check-out Time (HH:MM)</Text>
            <TextInput
              className="bg-white border border-gray-300 rounded-[10px] p-3.5 text-[15px] text-gray-900"
              value={checkOut}
              onChangeText={setCheckOut}
              placeholder="18:00"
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
              placeholder="Explain why you are submitting manual attendance..."
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* Submit */}
          <TouchableOpacity
            className={`bg-emerald-500 rounded-xl p-4 items-center mt-2 shadow-sm ${mutation.isPending ? 'opacity-60' : ''}`}
            onPress={handleSubmit}
            disabled={mutation.isPending}
            activeOpacity={0.8}
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="text-white text-base font-bold">Submit Request</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}
