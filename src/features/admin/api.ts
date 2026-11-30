import { apiClient } from '@/api/client';
import { ApiError, toApiError } from '@/api/errors';
import { fetchVisitDetail, fetchVisitReports, fetchVisitTasks } from '@/features/care/api';
import type { VisitReport, VisitTask } from '@/features/care/types';
import { toEmergencyCase, toEmergencyEvent } from '@/features/emergency/mappers';
import type { EmergencyCase, EmergencyEvent, EmergencyStatus } from '@/features/emergency/types/emergency';
import {
  toAppointment,
  toCurrentMembership,
  toHealthcareProvider,
  toListPage,
  toMedicalRecord,
  toMembershipUsageList,
  toServiceRequest,
  toVisit,
} from '@/features/home/api/mappers';
import type {
  Appointment,
  AppointmentStatus,
  CurrentMembership,
  HealthcareProvider,
  ListPage,
  MedicalRecord,
  MembershipUsage,
  NotificationPriority,
  ServiceRequest,
  ServiceRequestStatus,
  Visit,
  VisitStatus,
} from '@/features/home/types/home';
import type { AuthRole } from '@/features/auth/authTypes';
import { toMembershipRequest, toMembershipRequestPage } from '@/features/membership/mappers';
import type { MembershipRequest, MembershipRequestStatus } from '@/features/membership/membershipTypes';
import { toIsoDate } from '@/utils/date';
import {
  adminSeniorCreateBody,
  adminUserCreateBody,
  toAdminAuditLog,
  toAdminCareManager,
  toAdminCareManagerList,
  toAdminCaseloadPreview,
  toAdminCaseloadRestoreResult,
  toAdminCaseloadTransferResult,
  toAdminMembershipBenefit,
  toAdminMembershipPlan,
  toAdminMembershipRecord,
  toAdminNotification,
  toAdminSenior,
  toAdminSeniorPage,
  toAdminService,
  toAdminServiceCity,
  toAdminServiceCityList,
  toAdminServiceList,
  toAdminUser,
  toAdminUserPage,
} from './mappers';
import type {
  AdminAuditLog,
  AdminCareManager,
  AdminCareManagerCreate,
  AdminCaseloadPreview,
  AdminCaseloadRestoreResult,
  AdminCaseloadTransferResult,
  AdminStaffProvision,
  AdminCareManagerUpdate,
  AdminMembershipBenefit,
  AdminMembershipPlan,
  AdminMembershipRecord,
  AdminNotification,
  AdminSenior,
  AdminSeniorCreate,
  AdminService,
  AdminServiceCity,
  AdminServiceCityCreate,
  AdminServiceCityUpdate,
  AdminUser,
  AdminUserCreate,
  AdminUserUpdate,
  CaseloadTransferMode,
} from './types';

async function getMapped<T>(path: string, map: (data: unknown) => T, params?: Record<string, unknown>): Promise<T> {
  try {
    const response = await apiClient.get(path, { params });
    return map(response.data);
  } catch (error) {
    throw toApiError(error, 'admin');
  }
}

async function sendMapped<T>(
  method: 'post' | 'patch' | 'delete',
  path: string,
  map: (data: unknown) => T,
  body?: unknown,
): Promise<T> {
  try {
    const response = await apiClient.request({ method, url: path, data: body });
    return map(response.data);
  } catch (error) {
    throw toApiError(error, 'admin');
  }
}

export function fetchAdminUsers(params: {
  limit: number;
  offset: number;
  role?: AuthRole;
  email?: string;
}): Promise<ListPage<AdminUser>> {
  return getMapped('/users/', toAdminUserPage, {
    limit: params.limit,
    offset: params.offset,
    ...(params.role ? { role: params.role } : {}),
    ...(params.email ? { email: params.email } : {}),
  });
}

export function fetchAdminUser(id: string): Promise<AdminUser> {
  return getMapped(`/users/${id}`, toAdminUser);
}

export function createAdminUser(input: AdminUserCreate): Promise<AdminUser> {
  return sendMapped('post', '/users/', toAdminUser, adminUserCreateBody(input));
}

export function updateAdminUser(id: string, input: AdminUserUpdate): Promise<AdminUser> {
  const body: Record<string, unknown> = {};
  if (input.email !== undefined) body.email = input.email;
  if (input.phone !== undefined) body.phone = input.phone;
  if (input.role !== undefined) body.role = input.role;
  if (input.accountStatus !== undefined) body.account_status = input.accountStatus;
  return sendMapped('patch', `/users/${id}`, toAdminUser, body);
}

export function deleteAdminUser(id: string): Promise<AdminUser> {
  return sendMapped('delete', `/users/${id}`, toAdminUser);
}

export function fetchAdminSeniors(params: {
  limit: number;
  offset: number;
  segment?: string;
  serviceCity?: string;
}): Promise<ListPage<AdminSenior>> {
  return getMapped('/seniors/', toAdminSeniorPage, {
    limit: params.limit,
    offset: params.offset,
    ...(params.segment ? { segment: params.segment } : {}),
    ...(params.serviceCity ? { service_city: params.serviceCity } : {}),
  });
}

export function fetchAdminSenior(id: string): Promise<AdminSenior> {
  return getMapped(`/seniors/${id}`, toAdminSenior);
}

export async function fetchAdminSeniorByUserId(userId: string): Promise<AdminSenior | null> {
  try {
    return await getMapped(`/seniors/by-user/${userId}`, toAdminSenior);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function createAdminSenior(input: AdminSeniorCreate): Promise<AdminSenior> {
  return sendMapped('post', '/seniors/', toAdminSenior, adminSeniorCreateBody(input));
}

export function updateAdminSenior(
  id: string,
  input: {
    firstName?: string;
    lastName?: string;
    dateOfBirth?: string;
    address?: string;
    emergencyContact?: string;
    preferredLanguage?: string;
    familyContact1Name?: string | null;
    familyContact1Phone?: string | null;
    familyContact2Name?: string | null;
    familyContact2Phone?: string | null;
    preferredHospital?: string | null;
    email?: string;
    phone?: string;
    careManagerId?: string | null;
    companionId?: string | null;
  },
): Promise<AdminSenior> {
  const body: Record<string, unknown> = {};
  if (input.firstName !== undefined) body.first_name = input.firstName;
  if (input.lastName !== undefined) body.last_name = input.lastName;
  if (input.dateOfBirth !== undefined) body.date_of_birth = toIsoDate(input.dateOfBirth);
  if (input.address !== undefined) body.address = input.address;
  if (input.emergencyContact !== undefined) body.emergency_contact = input.emergencyContact;
  if (input.preferredLanguage !== undefined) body.preferred_language = input.preferredLanguage;
  if (input.familyContact1Name !== undefined) body.family_contact_1_name = input.familyContact1Name;
  if (input.familyContact1Phone !== undefined) body.family_contact_1_phone = input.familyContact1Phone;
  if (input.familyContact2Name !== undefined) body.family_contact_2_name = input.familyContact2Name;
  if (input.familyContact2Phone !== undefined) body.family_contact_2_phone = input.familyContact2Phone;
  if (input.preferredHospital !== undefined) body.preferred_hospital = input.preferredHospital;
  if (input.email !== undefined) body.email = input.email;
  if (input.phone !== undefined) body.phone = input.phone;
  if (input.careManagerId !== undefined) body.care_manager_id = input.careManagerId;
  if (input.companionId !== undefined) body.companion_id = input.companionId;
  return sendMapped('patch', `/seniors/${id}`, toAdminSenior, body);
}

export function deleteAdminSenior(id: string): Promise<AdminSenior> {
  return sendMapped('delete', `/seniors/${id}`, toAdminSenior);
}

export function fetchAdminCareManagers(): Promise<AdminCareManager[]> {
  return getMapped('/care/', toAdminCareManagerList);
}

export function fetchAdminCareManager(id: string): Promise<AdminCareManager> {
  return getMapped(`/care/${id}`, toAdminCareManager);
}

export async function fetchAdminCareManagerByUserId(userId: string): Promise<AdminCareManager | null> {
  try {
    return await getMapped(`/care/by-user/${userId}`, toAdminCareManager);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function createAdminCareManager(input: AdminCareManagerCreate): Promise<AdminCareManager> {
  return sendMapped('post', '/care/', toAdminCareManager, {
    user_id: input.userId,
    employee_id: input.employeeId,
    first_name: input.firstName,
    last_name: input.lastName,
    skills: input.skills,
    experience: input.experience,
    languages: input.languages,
    availability: input.availability,
    status: input.status,
    staff_kind: input.staffKind,
    companion_service_slugs: input.companionServiceSlugs ?? [],
  });
}

export function provisionAdminStaff(input: AdminStaffProvision): Promise<AdminCareManager> {
  return sendMapped('post', '/care/provision', toAdminCareManager, {
    email: input.email.trim().toLowerCase(),
    phone: input.phone.trim(),
    password: input.password,
    first_name: input.firstName.trim(),
    last_name: input.lastName.trim(),
    employee_id: input.employeeId.trim(),
    staff_kind: input.staffKind,
    companion_service_slugs: input.companionServiceSlugs ?? [],
    skills: input.skills ?? null,
    experience: input.experience ?? null,
    languages: input.languages ?? null,
    availability: input.availability ?? null,
    status: input.status ?? 'ACTIVE',
  });
}

export function updateAdminCareManager(id: string, input: AdminCareManagerUpdate): Promise<AdminCareManager> {
  const body: Record<string, unknown> = {};
  if (input.employeeId !== undefined) body.employee_id = input.employeeId;
  if (input.firstName !== undefined) body.first_name = input.firstName;
  if (input.lastName !== undefined) body.last_name = input.lastName;
  if (input.skills !== undefined) body.skills = input.skills;
  if (input.status !== undefined) body.status = input.status;
  if (input.experience !== undefined) body.experience = input.experience;
  if (input.languages !== undefined) body.languages = input.languages;
  if (input.availability !== undefined) body.availability = input.availability;
  if (input.staffKind !== undefined) body.staff_kind = input.staffKind;
  if (input.companionServiceSlugs !== undefined) body.companion_service_slugs = input.companionServiceSlugs;
  return sendMapped('patch', `/care/${id}`, toAdminCareManager, body);
}

export function deleteAdminCareManager(id: string): Promise<AdminCareManager> {
  return sendMapped('delete', `/care/${id}`, toAdminCareManager);
}

export function fetchAdminCaseloadPreview(id: string): Promise<AdminCaseloadPreview> {
  return getMapped(`/care/${id}/caseload`, toAdminCaseloadPreview);
}

export function transferAdminCaseload(
  id: string,
  input: {
    substituteId: string;
    mode: CaseloadTransferMode;
    transferVisits?: boolean;
  },
): Promise<AdminCaseloadTransferResult> {
  return sendMapped('post', `/care/${id}/transfer-caseload`, toAdminCaseloadTransferResult, {
    substitute_id: input.substituteId,
    mode: input.mode,
    transfer_visits: input.transferVisits ?? true,
  });
}

export function restoreAdminCaseload(id: string): Promise<AdminCaseloadRestoreResult> {
  return sendMapped('post', `/care/${id}/restore-caseload`, toAdminCaseloadRestoreResult);
}

export function approveAdminCareManager(
  id: string,
  input: { status?: string; employeeId?: string } = {},
): Promise<AdminCareManager> {
  return sendMapped('post', `/care/${id}/approve`, toAdminCareManager, {
    status: input.status ?? 'ACTIVE',
    employee_id: input.employeeId,
  });
}

export function fetchAdminServices(): Promise<AdminService[]> {
  return getMapped('/services/', toAdminServiceList);
}

export function createAdminService(input: {
  name: string;
  category: string;
  description: string;
  coverImage?: string | null;
}): Promise<AdminService> {
  return sendMapped('post', '/services/', toAdminService, {
    name: input.name,
    category: input.category,
    description: input.description,
    ...(input.coverImage !== undefined ? { cover_image: input.coverImage } : {}),
  });
}

export function updateAdminService(
  id: string,
  input: {
    name?: string;
    category?: string;
    description?: string;
    coverImage?: string | null;
    callHoursText?: string | null;
    supportPhone?: string | null;
  },
): Promise<AdminService> {
  return sendMapped('patch', `/services/${id}`, toAdminService, {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.category !== undefined ? { category: input.category } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.coverImage !== undefined ? { cover_image: input.coverImage } : {}),
    ...(input.callHoursText !== undefined ? { call_hours_text: input.callHoursText } : {}),
    ...(input.supportPhone !== undefined ? { support_phone: input.supportPhone } : {}),
  });
}

export function fetchAdminServiceRequests(params: {
  limit: number;
  offset: number;
  status?: ServiceRequestStatus;
  seniorId?: string;
  serviceSlug?: string;
}): Promise<ListPage<ServiceRequest>> {
  return getMapped('/services/requests', (data) => toListPage(data, toServiceRequest, 'service requests'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.status ? { status: params.status } : {}),
    ...(params.seniorId ? { senior_id: params.seniorId } : {}),
    ...(params.serviceSlug ? { service_slug: params.serviceSlug } : {}),
  });
}

export function fetchAdminUnassignedServiceRequestCounts(): Promise<Record<string, number>> {
  return getMapped('/services/requests/unassigned-counts', (data) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {};
    }
    const counts: Record<string, number> = {};
    for (const [slug, value] of Object.entries(data as Record<string, unknown>)) {
      if (typeof value === 'number' && value > 0) {
        counts[slug] = value;
      }
    }
    return counts;
  });
}

export function assignAdminServiceRequest(
  id: string,
  careManagerIds: string | readonly string[],
): Promise<ServiceRequest> {
  const ids = (Array.isArray(careManagerIds) ? careManagerIds : [careManagerIds]).filter(Boolean);
  return sendMapped('post', `/services/requests/${id}/assign`, toServiceRequest, {
    care_manager_ids: ids,
  });
}

export function autoAssignAdminServiceRequest(id: string): Promise<ServiceRequest> {
  return sendMapped('post', `/services/requests/${id}/auto-assign`, toServiceRequest);
}

export function updateAdminServiceRequest(
  id: string,
  status: ServiceRequestStatus,
  proofPhoto?: string | null,
): Promise<ServiceRequest> {
  return sendMapped('patch', `/services/requests/${id}`, toServiceRequest, {
    status,
    ...(proofPhoto ? { proof_photo: proofPhoto } : {}),
  });
}

export function fetchAdminVisits(params: {
  limit: number;
  offset: number;
  today?: boolean;
  upcoming?: boolean;
  seniorId?: string;
  careManagerId?: string;
  status?: VisitStatus;
}): Promise<ListPage<Visit>> {
  return getMapped('/visits/', (data) => toListPage(data, toVisit, 'visits'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.today ? { today: true } : {}),
    ...(params.upcoming ? { upcoming: true } : {}),
    ...(params.seniorId ? { senior_id: params.seniorId } : {}),
    ...(params.careManagerId ? { care_manager_id: params.careManagerId } : {}),
    ...(params.status ? { status: params.status } : {}),
  });
}

export function createAdminVisit(input: {
  seniorId: string;
  careManagerId?: string;
  status?: VisitStatus;
  scheduledAt?: string;
  notes?: string;
  serviceSlug?: string;
}): Promise<Visit> {
  return sendMapped('post', '/visits/', toVisit, {
    senior_id: input.seniorId,
    care_manager_id: input.careManagerId,
    status: input.status,
    scheduled_at: input.scheduledAt,
    notes: input.notes,
    service_slug: input.serviceSlug,
  });
}

export function updateAdminVisit(
  id: string,
  input: {
    careManagerId?: string;
    status?: VisitStatus;
    scheduledAt?: string;
    notes?: string;
    serviceSlug?: string;
    proofPhoto?: string | null;
  },
): Promise<Visit> {
  const body: Record<string, unknown> = {};
  if (input.careManagerId !== undefined) body.care_manager_id = input.careManagerId;
  if (input.status !== undefined) body.status = input.status;
  if (input.scheduledAt !== undefined) body.scheduled_at = input.scheduledAt;
  if (input.notes !== undefined) body.notes = input.notes;
  if (input.serviceSlug !== undefined) body.service_slug = input.serviceSlug;
  if (input.proofPhoto) body.proof_photo = input.proofPhoto;
  return sendMapped('patch', `/visits/${id}`, toVisit, body);
}

export { fetchVisitDetail as fetchAdminVisitDetail, fetchVisitTasks as fetchAdminVisitTasks, fetchVisitReports as fetchAdminVisitReports };

export function fetchAdminAppointments(params: {
  limit: number;
  offset: number;
  seniorId?: string;
  upcoming?: boolean;
  status?: AppointmentStatus;
}): Promise<ListPage<Appointment>> {
  return getMapped('/appointments/', (data) => toListPage(data, toAppointment, 'appointments'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.seniorId ? { senior_id: params.seniorId } : {}),
    ...(params.upcoming ? { upcoming: true } : {}),
    ...(params.status ? { status: params.status } : {}),
  });
}

export function fetchAdminProviders(): Promise<ListPage<HealthcareProvider>> {
  return getMapped('/healthcare/providers', (data) => toListPage(data, toHealthcareProvider, 'providers'));
}

export function fetchAdminMembershipPlans(params: { limit: number; offset: number }): Promise<ListPage<AdminMembershipPlan>> {
  return getMapped('/memberships/plans', (data) => toListPage(data, toAdminMembershipPlan, 'membership plans'), params);
}

export function fetchAdminMembershipBenefits(params: {
  limit: number;
  offset: number;
  planId?: string;
}): Promise<ListPage<AdminMembershipBenefit>> {
  return getMapped('/memberships/benefits', (data) => toListPage(data, toAdminMembershipBenefit, 'membership benefits'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.planId ? { plan_id: params.planId } : {}),
  });
}

export function fetchAdminMembershipRecords(params: {
  limit: number;
  offset: number;
  seniorId?: string;
}): Promise<ListPage<AdminMembershipRecord>> {
  return getMapped('/memberships/records', (data) => toListPage(data, toAdminMembershipRecord, 'membership records'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.seniorId ? { senior_id: params.seniorId } : {}),
  });
}

export function fetchAdminCurrentMembership(seniorId: string): Promise<CurrentMembership> {
  return getMapped('/memberships/current', toCurrentMembership, { senior_id: seniorId });
}

export function fetchAdminMembershipUsage(seniorId: string): Promise<MembershipUsage[]> {
  return getMapped('/memberships/current/usage', toMembershipUsageList, { senior_id: seniorId });
}

export function fetchAdminMembershipRequests(params: {
  limit: number;
  offset: number;
  status?: MembershipRequestStatus;
}): Promise<ListPage<MembershipRequest>> {
  return getMapped('/memberships/requests', toMembershipRequestPage, {
    limit: params.limit,
    offset: params.offset,
    ...(params.status ? { status: params.status } : {}),
  });
}

export function reviewAdminMembershipRequest(
  id: string,
  status: Extract<MembershipRequestStatus, 'APPROVED' | 'REJECTED'>,
): Promise<MembershipRequest> {
  return sendMapped('patch', `/memberships/requests/${id}`, toMembershipRequest, { status });
}

export function updateAdminMembershipRequestStage(
  id: string,
  input: {
    stage?: string;
    visitScheduledStart?: string;
    visitScheduledEnd?: string;
    careManagerId?: string | null;
    companionId?: string | null;
    clearCareManager?: boolean;
    clearCompanion?: boolean;
  },
): Promise<MembershipRequest> {
  return sendMapped('patch', `/memberships/requests/${id}/stage`, toMembershipRequest, {
    ...(input.stage ? { stage: input.stage } : {}),
    ...(input.visitScheduledStart ? { visit_scheduled_start: input.visitScheduledStart } : {}),
    ...(input.visitScheduledEnd ? { visit_scheduled_end: input.visitScheduledEnd } : {}),
    ...(input.careManagerId ? { care_manager_id: input.careManagerId } : {}),
    ...(input.companionId ? { companion_id: input.companionId } : {}),
    ...(input.clearCareManager ? { clear_care_manager: true } : {}),
    ...(input.clearCompanion ? { clear_companion: true } : {}),
  });
}

export function cancelAdminMembershipRecord(id: string): Promise<AdminMembershipRecord> {
  return sendMapped('post', `/memberships/records/${id}/cancel`, toAdminMembershipRecord);
}

export function fetchAdminEmergencies(params: {
  limit: number;
  offset: number;
  status?: EmergencyStatus;
  seniorId?: string;
}): Promise<ListPage<EmergencyCase>> {
  return getMapped('/emergency/', (data) => toListPage(data, toEmergencyCase, 'emergency cases'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.status ? { status: params.status } : {}),
    ...(params.seniorId ? { senior_id: params.seniorId } : {}),
  });
}

export function fetchAdminEmergency(id: string): Promise<EmergencyCase> {
  return getMapped(`/emergency/${id}`, toEmergencyCase);
}

export function fetchAdminEmergencyEvents(id: string): Promise<ListPage<EmergencyEvent>> {
  return getMapped(`/emergency/${id}/events`, (data) => toListPage(data, toEmergencyEvent, 'emergency events'));
}

export function updateAdminEmergencyStatus(id: string, status: EmergencyStatus): Promise<EmergencyCase> {
  return sendMapped('patch', `/emergency/${id}`, toEmergencyCase, { status });
}

export function fetchAdminNotifications(params: {
  limit: number;
  offset: number;
  userId?: string;
  priority?: NotificationPriority;
  isRead?: boolean;
}): Promise<ListPage<AdminNotification>> {
  return getMapped('/notifications/admin', (data) => toListPage(data, toAdminNotification, 'notifications'), {
    limit: params.limit,
    offset: params.offset,
    ...(params.userId ? { user_id: params.userId } : {}),
    ...(params.priority ? { priority: params.priority } : {}),
    ...(params.isRead === undefined ? {} : { is_read: params.isRead }),
  });
}

export function fetchAdminAuditLogs(params: { limit: number; offset: number }): Promise<ListPage<AdminAuditLog>> {
  return getMapped('/audit/', (data) => toListPage(data, toAdminAuditLog, 'audit logs'), params);
}

export function fetchAdminServiceCities(includeInactive = false): Promise<AdminServiceCity[]> {
  return getMapped('/cities', toAdminServiceCityList, {
    include_inactive: includeInactive,
  });
}

export async function createAdminServiceCity(input: AdminServiceCityCreate): Promise<AdminServiceCity> {
  try {
    const response = await apiClient.post('/cities', {
      slug: input.slug,
      label: input.label,
      hint: input.hint ?? '',
      tier: input.tier,
      keywords: input.keywords ?? [],
      min_lat: input.minLat ?? null,
      max_lat: input.maxLat ?? null,
      min_lng: input.minLng ?? null,
      max_lng: input.maxLng ?? null,
      sort_order: input.sortOrder ?? 0,
      is_active: input.isActive ?? true,
    });
    return toAdminServiceCity(response.data);
  } catch (error) {
    throw toApiError(error);
  }
}

export async function updateAdminServiceCity(
  id: string,
  input: AdminServiceCityUpdate,
): Promise<AdminServiceCity> {
  try {
    const body: Record<string, unknown> = {};
    if (input.label !== undefined) body.label = input.label;
    if (input.hint !== undefined) body.hint = input.hint;
    if (input.tier !== undefined) body.tier = input.tier;
    if (input.keywords !== undefined) body.keywords = input.keywords;
    if (input.minLat !== undefined) body.min_lat = input.minLat;
    if (input.maxLat !== undefined) body.max_lat = input.maxLat;
    if (input.minLng !== undefined) body.min_lng = input.minLng;
    if (input.maxLng !== undefined) body.max_lng = input.maxLng;
    if (input.sortOrder !== undefined) body.sort_order = input.sortOrder;
    if (input.isActive !== undefined) body.is_active = input.isActive;
    const response = await apiClient.patch(`/cities/${id}`, body);
    return toAdminServiceCity(response.data);
  } catch (error) {
    throw toApiError(error);
  }
}

export function fetchAdminMedicalRecords(seniorId: string): Promise<ListPage<MedicalRecord>> {
  return getMapped('/healthcare/medical-records', (data) => toListPage(data, toMedicalRecord, 'medical records'), {
    senior_id: seniorId,
  });
}

export type { VisitTask, VisitReport };
