import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { getApiErrorMessage } from '@/api/errors';
import { ConfirmDialog, PrimaryButton, TextField } from '@/components';
import { Icon } from '@/components/ui';
import { cardSurface, colors, spacing, typography } from '@/constants/theme';
import { ExpenseSubmitForm } from '@/features/credits/ExpenseSubmitForm';
import { getSectionState } from '@/features/home/selectors/homeViewModel';
import { MARKETPLACE_SERVICES } from '@/features/services/serviceCatalog';
import { requiresProofPhoto, usesCreditExpense, usesLabReportProof } from '@/features/services/servicePolicy';
import { CareQueryView } from './components/CareQueryView';
import { CareSubScreen } from './components/CareSubScreen';
import { useCreateVisitReport, useUpdateVisitStatus, useVisitDetail } from './hooks';
import { ProofPhotoField } from './ProofPhotoField';
import { visitSeniorLabel } from './selectors';

type Notice = {
  title: string;
  message: string;
  goTasks?: boolean;
};

export function StaffTaskCompleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitQuery = useVisitDetail(id);
  const createReport = useCreateVisitReport();
  const updateStatus = useUpdateVisitStatus();
  const [summary, setSummary] = useState('');
  const [issuesNoted, setIssuesNoted] = useState('');
  const [proofPhoto, setProofPhoto] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [expenseReady, setExpenseReady] = useState(false);
  const visit = visitQuery.data;
  const busy = createReport.isPending || updateStatus.isPending;
  const state = getSectionState({
    isPending: visitQuery.isPending,
    isError: visitQuery.isError,
    isEmpty: visitQuery.isSuccess && !visitQuery.data,
  });
  const serviceTitle =
    MARKETPLACE_SERVICES.find((item) => item.id === visit?.serviceSlug)?.title ?? 'Service expense';
  const showExpense =
    expenseReady &&
    Boolean(visit?.serviceRequestId) &&
    usesCreditExpense(visit?.serviceSlug);

  const goTasks = () => router.replace('/(care)/tasks' as Href);

  const dismissNotice = () => {
    const shouldGo = notice?.goTasks;
    setNotice(null);
    if (shouldGo && !showExpense) {
      goTasks();
    }
  };

  const onSubmit = async () => {
    if (!visit) {
      return;
    }
    if (requiresProofPhoto(visit.serviceSlug) && !proofPhoto) {
      setNotice({
        title: usesLabReportProof(visit.serviceSlug) ? 'Lab report required' : 'Proof required',
        message: usesLabReportProof(visit.serviceSlug)
          ? 'Attach the lab report or a photo showing the test was done before closing this task.'
          : 'Attach a proof photo or report file before closing this service.',
      });
      return;
    }
    try {
      await createReport.mutateAsync({
        visitId: visit.id,
        summary: summary.trim() || 'Visit completed',
        issuesNoted: issuesNoted.trim() || null,
        proofPhoto,
      });
      await updateStatus.mutateAsync({ visitId: visit.id, status: 'COMPLETED', proofPhoto });
      if (visit.serviceRequestId && usesCreditExpense(visit.serviceSlug)) {
        setExpenseReady(true);
        setNotice({
          title: 'Report submitted',
          message: 'Submit any amount spent for admin approval, or skip if there was no bill.',
        });
      } else {
        setNotice({
          title: 'Report submitted',
          message: 'This visit is marked complete.',
          goTasks: true,
        });
      }
    } catch (error) {
      setNotice({
        title: 'Submit failed',
        message: getApiErrorMessage(error) || 'Could not submit the visit report. Please try again.',
      });
    }
  };

  return (
    <>
      <CareSubScreen title="Complete Task">
        <CareQueryView
          state={state}
          error={visitQuery.error}
          onRetry={() => void visitQuery.refetch()}
          loadingMessage="Loading visit..."
          emptyIcon="checkbox-outline"
          emptyTitle="Visit not found"
          emptyMessage="This visit is not available."
        >
          {visit ? (
            <>
              <View style={styles.success}>
                <Icon name="checkbox-outline" size={36} color={colors.safe} />
                <Text style={styles.successTitle}>
                  {showExpense ? 'Job completed' : 'Task ready to close'}
                </Text>
                <Text style={styles.successBody}>
                  {showExpense
                    ? `Add the actual amount for ${serviceTitle} so admin can approve the credit deduction.`
                    : usesLabReportProof(visit.serviceSlug)
                      ? `Add a short summary for ${visitSeniorLabel(visit.seniorId)}, then attach the lab report or proof the test was done.`
                      : `Add a short summary for ${visitSeniorLabel(visit.seniorId)}, then submit your report.`}
                </Text>
              </View>

              {showExpense ? (
                <ExpenseSubmitForm
                  serviceRequestId={visit.serviceRequestId ?? undefined}
                  serviceSlug={visit.serviceSlug}
                  title={serviceTitle}
                  allowSkip
                  onSubmitted={goTasks}
                  onSkip={goTasks}
                />
              ) : (
                <>
                  <View style={styles.form}>
                    <TextField
                      label="Remarks / Summary"
                      value={summary}
                      onChangeText={setSummary}
                      placeholder="What was completed during this visit?"
                      multiline
                    />
                    {requiresProofPhoto(visit.serviceSlug) ? (
                      <ProofPhotoField
                        value={proofPhoto}
                        onChange={setProofPhoto}
                        required
                        serviceSlug={visit.serviceSlug}
                      />
                    ) : null}
                    <TextField
                      label="Issues noted"
                      value={issuesNoted}
                      onChangeText={setIssuesNoted}
                      placeholder="Optional issues or follow-ups"
                      multiline
                    />
                  </View>

                  <PrimaryButton label="Submit Report" onPress={() => void onSubmit()} loading={busy} />
                </>
              )}
            </>
          ) : null}
        </CareQueryView>
      </CareSubScreen>
      <ConfirmDialog
        visible={Boolean(notice)}
        title={notice?.title ?? ''}
        message={notice?.message ?? ''}
        confirmLabel={notice?.goTasks ? 'Done' : 'OK'}
        hideCancel
        onConfirm={dismissNotice}
        onCancel={dismissNotice}
      />
    </>
  );
}

const styles = StyleSheet.create({
  success: {
    ...cardSurface,
    alignItems: 'center',
    padding: spacing.xxl,
    marginBottom: spacing.xl,
    backgroundColor: colors.safeSoft,
    borderColor: colors.safeSoft,
  },
  successTitle: {
    ...typography.subtitle,
    color: colors.safe,
    marginTop: spacing.md,
  },
  successBody: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  form: {
    gap: spacing.lg,
    marginBottom: spacing.xl,
  },
});
