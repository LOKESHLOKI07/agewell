import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  ErrorState,
  LoadingState,
  PrimaryButton,
  Screen,
  SectionHeader,
  StatusBadge,
} from '@/components';
import { colors, radius, shadows, spacing, tones, typography } from '@/constants/theme';
import { getApiErrorMessage } from '@/api/errors';
import { ProofAttachmentPreview } from '@/features/care/ProofAttachmentPreview';
import { useVisitDetail, useVisitReports, useVisitTasks } from '@/features/care/hooks';
import { getSectionState, humanizeStatus } from '@/features/home/selectors/homeViewModel';
import { useMyVisits } from '@/features/home/hooks/queries';
import { MARKETPLACE_SERVICES } from '@/features/services/serviceCatalog';
import { usesLabReportProof } from '@/features/services/servicePolicy';
import { TrackCareAssociateCard } from '@/features/tracking/components/TrackCareAssociateCard';
import { seniorAssociateTrackHref } from '@/features/tracking/selectors';
import { pickTrackableVisit } from '@/features/tracking/live';
import { formatLongDate, formatTime } from '@/utils/date';
import { VisitTaskChecklist } from './VisitTaskChecklist';

export function VisitDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const visitQuery = useVisitDetail(id);
  const reportsQuery = useVisitReports(id);
  const tasksQuery = useVisitTasks(id);
  const myVisits = useMyVisits();
  const liveVisit = pickTrackableVisit(myVisits.data?.items);
  const visit = visitQuery.data;
  const report = reportsQuery.data?.[0] ?? null;
  const tasks = tasksQuery.data ?? [];
  const state = getSectionState({
    isPending: visitQuery.isPending,
    isError: visitQuery.isError,
    isEmpty: visitQuery.isSuccess && !visitQuery.data,
  });
  const title = serviceTitle(visit?.serviceSlug);
  const when = visit?.scheduledAt ? `${formatLongDate(visit.scheduledAt)} · ${formatTime(visit.scheduledAt)}` : 'Time not set';
  const statusTone =
    visit?.status === 'COMPLETED' || visit?.status === 'CHECKED_OUT' ? tones.safe : tones.info;

  if (state === 'loading') {
    return (
      <Screen>
        <AppHeader title="Visit details" showBack />
        <LoadingState message="Loading visit details..." />
      </Screen>
    );
  }

  if (state === 'error' || state === 'empty' || !visit) {
    return (
      <Screen>
        <AppHeader title="Visit details" showBack />
        <ErrorState
          message={visitQuery.error ? getApiErrorMessage(visitQuery.error) : 'Visit not found'}
          onRetry={() => void visitQuery.refetch()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader title={title} subtitle={when} showBack />

      <View style={[styles.metaCard, shadows.card]}>
        <Row label="Visit type" value={title} />
        <Row label="Date" value={visit.scheduledAt ? formatLongDate(visit.scheduledAt) : 'Not set'} />
        <Row label="Time" value={visit.scheduledAt ? formatTime(visit.scheduledAt) : 'Not set'} />
        <Row label="Care associate" value={visit.careManagerName ?? 'Assigned staff'} />
        <View style={styles.statusRow}>
          <Text style={styles.rowLabel}>Status</Text>
          <StatusBadge
            presentation={{
              label: humanizeStatus(visit.status),
              color: statusTone.fg,
              background: statusTone.bg,
            }}
          />
        </View>
      </View>

      <VisitTaskChecklist tasks={tasks} showEmpty />

      <SectionHeader title="Care summary" />
      <View style={[styles.block, shadows.card]}>
        <Text style={styles.body}>
          {report?.summary ?? 'A care summary will appear after this visit is completed.'}
        </Text>
      </View>

      <SectionHeader title={usesLabReportProof(visit.serviceSlug) ? 'Lab report' : 'Proof'} />
      <View style={[styles.block, shadows.card]}>
        <ProofAttachmentPreview
          value={report?.proofPhoto}
          emptyLabel={
            usesLabReportProof(visit.serviceSlug)
              ? 'The lab report will appear here after staff complete this visit.'
              : 'Proof will appear here after this visit is completed.'
          }
        />
      </View>

      {report?.issuesNoted ? (
        <>
          <SectionHeader title="Issues noted" />
          <View style={[styles.block, shadows.card]}>
            <Text style={styles.body}>{report.issuesNoted}</Text>
          </View>
        </>
      ) : null}

      {liveVisit ? (
        <>
          <SectionHeader title="Live tracking" />
          <View style={styles.trackWrap}>
            <TrackCareAssociateCard visit={liveVisit} href={seniorAssociateTrackHref(liveVisit.id)} />
          </View>
        </>
      ) : null}

      <PrimaryButton
        label="View Full Report"
        onPress={() =>
          router.push({
            pathname: '/visits/[id]/report',
            params: { id: visit.id },
          })
        }
        accessibilityHint="Opens the full visit report"
      />
    </Screen>
  );
}

function serviceTitle(slug: string | null | undefined): string {
  return MARKETPLACE_SERVICES.find((item) => item.id === slug)?.title ?? 'Visit';
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  metaCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
    gap: spacing.md,
  },
  row: {
    gap: 2,
  },
  rowLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  rowValue: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  statusRow: {
    gap: spacing.sm,
  },
  block: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
  },
  body: {
    ...typography.body,
    color: colors.text,
    flex: 1,
  },
  trackWrap: {
    marginBottom: spacing.xxl,
  },
});
