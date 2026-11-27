import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { AppHeader, ErrorState, LoadingState, Screen, SectionHeader } from '@/components';
import { colors, radius, shadows, spacing, typography } from '@/constants/theme';
import { ProofAttachmentPreview } from '@/features/care/ProofAttachmentPreview';
import { useVisitDetail, useVisitReports, useVisitTasks } from '@/features/care/hooks';
import { getSectionState } from '@/features/home/selectors/homeViewModel';
import { MARKETPLACE_SERVICES } from '@/features/services/serviceCatalog';
import { usesLabReportProof } from '@/features/services/servicePolicy';
import { VisitTaskChecklist } from './VisitTaskChecklist';

export function VisitReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitQuery = useVisitDetail(id);
  const reportsQuery = useVisitReports(id);
  const tasksQuery = useVisitTasks(id);
  const visit = visitQuery.data;
  const report = reportsQuery.data?.[0] ?? null;
  const tasks = tasksQuery.data ?? [];
  const state = getSectionState({
    isPending: visitQuery.isPending || reportsQuery.isPending,
    isError: visitQuery.isError || reportsQuery.isError,
    isEmpty: visitQuery.isSuccess && !visitQuery.data,
  });
  const title = MARKETPLACE_SERVICES.find((item) => item.id === visit?.serviceSlug)?.title ?? 'Visit report';
  const lab = usesLabReportProof(visit?.serviceSlug);

  if (state === 'loading') {
    return (
      <Screen>
        <AppHeader title="Full report" showBack />
        <LoadingState message="Loading the visit report..." />
      </Screen>
    );
  }

  if (state === 'error' || state === 'empty' || !visit) {
    return (
      <Screen>
        <AppHeader title="Full report" showBack />
        <ErrorState
          message="This report could not be loaded."
          onRetry={() =>
            void Promise.all([visitQuery.refetch(), reportsQuery.refetch(), tasksQuery.refetch()])
          }
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title="Full report" subtitle={title} showBack />
      <Text style={styles.note}>
        {lab
          ? 'Staff uploaded this for the senior when they completed the lab / health-check visit.'
          : 'Staff uploaded this when they completed the visit.'}
      </Text>

      <VisitTaskChecklist tasks={tasks} showEmpty />

      <SectionHeader title="Care summary" />
      <View style={[styles.block, shadows.card]}>
        <Text style={styles.body}>{report?.summary ?? 'No summary yet.'}</Text>
      </View>

      <SectionHeader title={lab ? 'Lab report or proof' : 'Proof'} />
      <View style={[styles.block, shadows.card]}>
        <ProofAttachmentPreview
          value={report?.proofPhoto}
          emptyLabel={lab ? 'No lab report has been uploaded yet.' : 'No proof has been uploaded yet.'}
        />
      </View>

      <SectionHeader title="Issues noted" />
      <View style={[styles.block, shadows.card]}>
        <Text style={styles.body}>{report?.issuesNoted ?? 'None noted.'}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xl,
  },
  block: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
    gap: spacing.sm,
  },
  body: {
    ...typography.body,
    color: colors.text,
  },
});
