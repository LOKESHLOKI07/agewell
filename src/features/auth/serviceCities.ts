import type { ServiceTier } from './serviceArea';

type StaffRole = 'SENIOR' | 'FAMILY' | 'CARE_MANAGER' | 'ADMIN' | 'OPERATIONS';

/** City slug (e.g. mumbai, chandrapur, chennai). */
export type ServiceCity = string;

export type ServiceCityOption = {
  value: ServiceCity;
  label: string;
  hint: string;
  tier?: ServiceTier;
};

/** Fallback when the cities API has not loaded yet. */
export const SERVICE_CITY_OPTIONS: readonly ServiceCityOption[] = [
  { value: 'mumbai', label: 'Mumbai', hint: 'Kandivali & Borivali', tier: 'tier1' },
  { value: 'chandrapur', label: 'Chandrapur', hint: 'Warora, Bhadravati & Wani', tier: 'tier2' },
] as const;

export const SERVICE_CITIES: readonly ServiceCity[] = SERVICE_CITY_OPTIONS.map((item) => item.value);

export function isServiceCity(value: unknown): value is ServiceCity {
  return typeof value === 'string' && /^[a-z][a-z0-9_-]*$/.test(value);
}

export function serviceCityLabel(
  city: ServiceCity | null | undefined,
  options: readonly ServiceCityOption[] = SERVICE_CITY_OPTIONS,
): string {
  if (!city) return 'All cities';
  const known = options.find((item) => item.value === city);
  if (known) return known.label;
  return city.charAt(0).toUpperCase() + city.slice(1);
}

export function serviceCityFromTier(tier: ServiceTier | null | undefined): ServiceCity | null {
  if (tier === 'tier1') return 'mumbai';
  if (tier === 'tier2') return 'chandrapur';
  return null;
}

export function isSuperStaff(user: { role: StaffRole; serviceCity?: ServiceCity | null } | null | undefined): boolean {
  if (!user) return false;
  return (user.role === 'ADMIN' || user.role === 'OPERATIONS') && !user.serviceCity;
}

export function staffScopeLabel(
  user: { role: StaffRole; serviceCity?: ServiceCity | null } | null | undefined,
  options: readonly ServiceCityOption[] = SERVICE_CITY_OPTIONS,
): string {
  if (!user) return 'Staff';
  if (user.role !== 'ADMIN' && user.role !== 'OPERATIONS') {
    if (user.role === 'SENIOR') return 'Senior';
    if (user.role === 'FAMILY') return 'Family member';
    if (user.role === 'CARE_MANAGER') return 'Care manager';
    return 'Staff';
  }
  if (!user.serviceCity) {
    return user.role === 'ADMIN' ? 'Super admin' : 'Operations';
  }
  const city = serviceCityLabel(user.serviceCity, options);
  return user.role === 'ADMIN' ? `${city} admin` : `${city} operations`;
}
