import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog, PrimaryButton, SecondaryButton, TextField } from '@/components';
import { cardSurface, colors, spacing, typography } from '@/constants/theme';
import { getApiErrorMessage } from '@/api/errors';
import { creditPotLabel } from '@/features/services/servicePolicy';
import { submitCreditExpense } from './api';
import { creditQueryKeys } from './queryKeys';

export function ExpenseSubmitForm({
  serviceRequestId,
  emergencyCaseId,
  title,
  serviceSlug,
  allowSkip = false,
  onSubmitted,
  onSkip,
}: {
  serviceRequestId?: string;
  emergencyCaseId?: string;
  title: string;
  serviceSlug?: string | null;
  allowSkip?: boolean;
  onSubmitted?: () => void;
  onSkip?: () => void;
}) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [notice, setNotice] = useState<{ title: string; message: string; done?: boolean } | null>(null);
  const pot = creditPotLabel(serviceSlug) ?? (emergencyCaseId ? 'Emergency Credit' : 'Service Credit');

  const submit = useMutation({
    mutationFn: () => {
      const value = Number(amount);
      if (!Number.isFinite(value) || value <= 0) {
        throw new Error('Enter the actual amount spent.');
      }
      return submitCreditExpense({
        serviceRequestId,
        emergencyCaseId,
        amount: value,
        description: description.trim() || title,
      });
    },
    onSuccess: async () => {
      setAmount('');
      setDescription('');
      await queryClient.invalidateQueries({ queryKey: creditQueryKeys.all });
      setNotice({
        title: 'Submitted',
        message: `Expense is pending admin approval. ${pot} is unchanged until approved.`,
        done: true,
      });
    },
    onError: (error) => {
      setNotice({
        title: 'Could not submit',
        message: getApiErrorMessage(error),
      });
    },
  });

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Submit actual amount</Text>
      <Text style={styles.hint}>
        Uses {pot}. Admin must approve before this is deducted from the member’s balance.
      </Text>
      <TextField
        label="Amount (₹)"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0"
      />
      <TextField
        label="Details"
        value={description}
        onChangeText={setDescription}
        placeholder={title}
      />
      <PrimaryButton
        label={submit.isPending ? 'Submitting…' : 'Submit for approval'}
        onPress={() => void submit.mutate()}
        loading={submit.isPending}
      />
      {allowSkip ? (
        <SecondaryButton label="No amount to submit" onPress={() => onSkip?.()} disabled={submit.isPending} />
      ) : null}
      <ConfirmDialog
        visible={Boolean(notice)}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        confirmLabel="OK"
        hideCancel
        onConfirm={() => {
          const done = notice?.done;
          setNotice(null);
          if (done) {
            onSubmitted?.();
          }
        }}
        onCancel={() => setNotice(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...cardSurface,
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    ...typography.subtitle,
    color: colors.text,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
