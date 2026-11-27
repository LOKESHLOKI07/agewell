import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PillTabs } from '@/components/ui';
import { colors, spacing } from '@/constants/theme';
import { getSectionState } from '@/features/home/selectors/homeViewModel';
import { CareDispatchQueue } from './CareDispatchQueue';
import { CareQueryView } from './components/CareQueryView';
import { CareScreen } from './components/CareScreen';
import { StaffScheduleSection } from './components/StaffScheduleSection';
import {
  useCareDispatchQueue,
  useCareManagerProfile,
  useCareManagerTodayVisits,
  useDeliveries,
} from './hooks';
import {
  COMPLETED_DELIVERY_STATUSES,
  COMPLETED_VISIT_STATUSES,
  PENDING_DELIVERY_STATUSES,
  PENDING_VISIT_STATUSES,
  deliveryDetailHref,
  visitDetailHref,
} from './selectors';
import { parseStaffKind } from './staffKind';
import {
  activeServiceCompanionVisits,
  asDeliveryList,
  asVisitList,
  deliveryToStaffScheduleItem,
  dispatchRequestToStaffScheduleItem,
  visitToStaffScheduleItem,
} from './staffHomeModel';
import { staffHomeConfig } from './staffHomeConfig';

type TaskFilter = 'all' | 'pending' | 'completed';

export function StaffTasksScreen() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TaskFilter>('all');
  const profile = useCareManagerProfile();
  const staffKind = parseStaffKind(profile.data?.staffKind);
  const isServiceCompanion = staffKind === 'DELIVERY_EXECUTIVE';
  const config = staffHomeConfig(staffKind);
  const visitsQuery = useCareManagerTodayVisits();
  const deliveriesQuery = useDeliveries();
  const dispatchQueue = useCareDispatchQueue(!isServiceCompanion);

  const visits = isServiceCompanion
    ? activeServiceCompanionVisits(visitsQuery.data?.items)
    : asVisitList(visitsQuery.data?.items);
  const deliveries = asDeliveryList(deliveriesQuery.data?.items);
  const myId = profile.data?.id;
  const awaiting = useMemo(() => {
    if (isServiceCompanion) return [];
    return (dispatchQueue.data?.items ?? []).filter(
      (item) => item.awaitingDispatch !== false && (!myId || !item.dispatcherId || item.dispatcherId === myId),
    );
  }, [dispatchQueue.data?.items, isServiceCompanion, myId]);
  const dispatchItems = useMemo(
    () => awaiting.map(dispatchRequestToStaffScheduleItem),
    [awaiting],
  );

  const allItems = useMemo(() => {
    if (isServiceCompanion) {
      return [
        ...deliveries.map(deliveryToStaffScheduleItem),
        ...visits.map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix)),
      ];
    }
    return [
      ...dispatchItems,
      ...visits.map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix)),
    ];
  }, [config.itemPrefix, deliveries, dispatchItems, isServiceCompanion, visits]);

  const pendingItems = useMemo(() => {
    if (isServiceCompanion) {
      return [
        ...deliveries
          .filter((item) => PENDING_DELIVERY_STATUSES.has(item.status))
          .map(deliveryToStaffScheduleItem),
        ...visits
          .filter((visit) => PENDING_VISIT_STATUSES.has(visit.status))
          .map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix)),
      ];
    }
    return [
      ...dispatchItems,
      ...visits
        .filter((visit) => PENDING_VISIT_STATUSES.has(visit.status))
        .map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix)),
    ];
  }, [config.itemPrefix, deliveries, dispatchItems, isServiceCompanion, visits]);

  const completedItems = useMemo(() => {
    if (isServiceCompanion) {
      return [
        ...deliveries
          .filter((item) => COMPLETED_DELIVERY_STATUSES.has(item.status))
          .map(deliveryToStaffScheduleItem),
        ...visits
          .filter((visit) => COMPLETED_VISIT_STATUSES.has(visit.status))
          .map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix)),
      ];
    }
    return visits
      .filter((visit) => COMPLETED_VISIT_STATUSES.has(visit.status))
      .map((visit) => visitToStaffScheduleItem(visit, config.itemPrefix));
  }, [config.itemPrefix, deliveries, isServiceCompanion, visits]);

  const filtered =
    tab === 'pending' ? pendingItems : tab === 'completed' ? completedItems : allItems;

  const state = getSectionState({
    isPending:
      visitsQuery.isPending ||
      (isServiceCompanion ? deliveriesQuery.isPending : dispatchQueue.isPending),
    isError: visitsQuery.isError || (isServiceCompanion && deliveriesQuery.isError),
    isEmpty: filtered.length === 0,
  });

  const options = [
    { value: 'all' as const, label: `All (${allItems.length})` },
    { value: 'pending' as const, label: `Pending (${pendingItems.length})` },
    { value: 'completed' as const, label: `Completed (${completedItems.length})` },
  ];

  return (
    <View style={[styles.safe, { paddingTop: insets.top }]}>
      <CareScreen
        title="My Tasks"
        subtitle={
          isServiceCompanion
            ? 'Deliveries and errand jobs assigned to you today.'
            : 'Visits and Service Companion handoffs assigned to you.'
        }
      >
        {!isServiceCompanion ? <CareDispatchQueue /> : null}
        <View style={styles.tabs}>
          <PillTabs value={tab} options={options} onChange={setTab} accessibilityLabel="Task filters" />
        </View>
        <CareQueryView
          state={state}
          error={visitsQuery.error ?? (isServiceCompanion ? deliveriesQuery.error : undefined)}
          onRetry={() => {
            void visitsQuery.refetch();
            if (isServiceCompanion) {
              void deliveriesQuery.refetch();
            }
          }}
          loadingMessage={isServiceCompanion ? 'Loading jobs...' : 'Loading tasks...'}
          emptyIcon={config.emptyIcon}
          emptyTitle={
            tab === 'completed' ? 'No completed tasks' : tab === 'pending' ? 'No pending tasks' : config.emptyTitle
          }
          emptyMessage={config.emptyMessage}
        >
          <StaffScheduleSection
            title={tab === 'all' ? 'All tasks' : tab === 'pending' ? 'Pending' : 'Completed'}
            items={filtered}
            onPressItem={(item) => {
              if (item.kind === 'dispatch') {
                return;
              }
              if (item.kind === 'delivery') {
                router.push(deliveryDetailHref(item.id) as unknown as Href);
                return;
              }
              router.push(visitDetailHref(item.id) as unknown as Href);
            }}
          />
        </CareQueryView>
      </CareScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  tabs: {
    marginBottom: spacing.xl,
  },
});
