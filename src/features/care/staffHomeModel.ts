import type { ColorTone } from '@/constants/theme';
import type { ServiceRequest, Visit } from '@/features/home/types/home';
import { MARKETPLACE_SERVICES } from '@/features/services/serviceCatalog';
import { formatTime } from '@/utils/date';
import type { StaffHomeConfig } from './staffHomeConfig';
import { PENDING_VISIT_STATUSES, summarizeCareToday, visitSeniorLabel } from './selectors';
import type { AttendanceRecord, Delivery, DeliveryStatus } from './types';

export type StaffScheduleItem = {
  id: string;
  timeLabel: string;
  title: string;
  location: string | null;
  statusLabel: string;
  statusTone: ColorTone;
  kind?: 'visit' | 'delivery' | 'dispatch';
};

export type StaffSummaryStat = {
  value: number | string;
  label: string;
  tone: ColorTone;
};

function humanizeFallback(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function staffVisitStatusPresentation(status: string): { label: string; tone: ColorTone } {
  switch (status) {
    case 'IN_PROGRESS':
    case 'CHECKED_IN':
      return { label: 'In Progress', tone: 'safe' };
    case 'COMPLETED':
    case 'CHECKED_OUT':
      return { label: 'Completed', tone: 'safe' };
    case 'SCHEDULED':
      return { label: 'Upcoming', tone: 'info' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'default' };
    case 'NO_SHOW':
      return { label: 'No Show', tone: 'emergency' };
    default:
      return { label: humanizeFallback(status), tone: 'primary' };
  }
}

export function staffDeliveryStatusPresentation(status: DeliveryStatus): { label: string; tone: ColorTone } {
  switch (status) {
    case 'EN_ROUTE':
      return { label: 'En Route', tone: 'info' };
    case 'COMPLETED':
      return { label: 'Completed', tone: 'safe' };
    case 'PENDING':
      return { label: 'Pending', tone: 'warning' };
    case 'FAILED':
      return { label: 'Failed', tone: 'emergency' };
    default:
      return { label: humanizeFallback(status), tone: 'primary' };
  }
}

export function visitToStaffScheduleItem(visit: Visit, itemPrefix: string): StaffScheduleItem {
  const status = staffVisitStatusPresentation(visit.status);
  const serviceTitle =
    MARKETPLACE_SERVICES.find((item) => item.id === visit.serviceSlug)?.title ?? itemPrefix;
  return {
    id: visit.id,
    timeLabel: visit.scheduledAt ? formatTime(visit.scheduledAt) : 'Time TBD',
    title: `${serviceTitle} - ${visitSeniorLabel(visit.seniorId)}`,
    location: visit.notes?.trim() || null,
    statusLabel: status.label,
    statusTone: status.tone,
    kind: 'visit',
  };
}

export function deliveryToStaffScheduleItem(delivery: Delivery): StaffScheduleItem {
  const status = staffDeliveryStatusPresentation(delivery.status);
  const customer = delivery.customerName?.trim() || 'Customer';
  return {
    id: delivery.id,
    timeLabel: delivery.scheduledAt ? formatTime(delivery.scheduledAt) : 'Time TBD',
    title: `${delivery.title} - ${customer}`,
    location: delivery.location,
    statusLabel: status.label,
    statusTone: status.tone,
    kind: 'delivery',
  };
}

/** Soft-dispatch / auto-assign handoff tickets (grocery, banking, errands, etc.). */
export function dispatchRequestToStaffScheduleItem(request: ServiceRequest): StaffScheduleItem {
  const senior = request.seniorName?.trim() || 'Senior';
  return {
    id: request.id,
    timeLabel: request.createdAt ? formatTime(request.createdAt) : 'Now',
    title: `${request.serviceName} - ${senior}`,
    location: request.notes?.trim() || null,
    statusLabel: 'Action needed',
    statusTone: 'warning',
    kind: 'dispatch',
  };
}

export function buildVisitStaffSummary(
  config: StaffHomeConfig,
  visits: Visit[],
  awaitingDispatchCount = 0,
): StaffSummaryStat[] {
  const list = Array.isArray(visits) ? visits : [];
  const summary = summarizeCareToday(list);
  const awaiting = Math.max(0, awaitingDispatchCount);
  return [
    { value: summary.total + awaiting, label: config.summary.primary, tone: 'info' },
    { value: summary.completed, label: config.summary.completed, tone: 'safe' },
    { value: summary.inProgress, label: config.summary.third, tone: config.summary.thirdTone },
    { value: summary.emergency, label: config.summary.fourth, tone: config.summary.fourthTone },
  ];
}

export function buildDeliveryStaffSummary(config: StaffHomeConfig, deliveries: Delivery[]): StaffSummaryStat[] {
  return buildServiceCompanionJobSummary(config, deliveries, []);
}

/** Grocery/medicine are deliveries; errands/banking handoffs create visits — SC home shows both. */
export function buildServiceCompanionJobSummary(
  config: StaffHomeConfig,
  deliveries: Delivery[],
  visits: Visit[],
): StaffSummaryStat[] {
  const deliveryList = Array.isArray(deliveries) ? deliveries : [];
  const visitList = activeServiceCompanionVisits(visits);
  const completed =
    deliveryList.filter((item) => item.status === 'COMPLETED').length +
    visitList.filter((item) => item.status === 'COMPLETED' || item.status === 'CHECKED_OUT').length;
  const pending =
    deliveryList.filter((item) => item.status === 'PENDING' || item.status === 'EN_ROUTE').length +
    visitList.filter((item) => PENDING_VISIT_STATUSES.has(item.status)).length;
  const failed = deliveryList.filter((item) => item.status === 'FAILED').length;
  return [
    { value: deliveryList.length + visitList.length, label: config.summary.primary, tone: 'info' },
    { value: completed, label: config.summary.completed, tone: 'safe' },
    { value: pending, label: config.summary.third, tone: config.summary.thirdTone },
    { value: failed, label: config.summary.fourth, tone: config.summary.fourthTone },
  ];
}

export function activeServiceCompanionVisits(visits: Visit[] | null | undefined): Visit[] {
  return asVisitList(visits).filter((item) => item.status !== 'CANCELLED');
}

export function isAttendanceOnDuty(attendance: AttendanceRecord | null | undefined): boolean {
  if (!attendance) {
    return false;
  }
  return !attendance.checkOutAt && attendance.status.toUpperCase() !== 'CHECKED_OUT';
}

export function dutySinceLabelFromAttendance(attendance: AttendanceRecord | null | undefined): string | null {
  if (!attendance || !isAttendanceOnDuty(attendance)) {
    return null;
  }
  return formatTime(attendance.checkInAt);
}

/** Placeholder until the API exposes shift start. */
export function defaultDutySinceLabel(): string {
  return '08:30 AM';
}

export function asVisitList(items: Visit[] | null | undefined): Visit[] {
  return Array.isArray(items) ? items : [];
}

export function asDeliveryList(items: Delivery[] | null | undefined): Delivery[] {
  return Array.isArray(items) ? items : [];
}
