import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, SecondaryButton, TextField } from '@/components';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAuthStore } from '@/features/auth/authStore';
import { isSuperStaff } from '@/features/auth/serviceCities';
import { AdminFilterChips } from './components/AdminFilterChips';
import { AdminQueryView } from './components/AdminQueryView';
import { AdminScreen } from './components/AdminScreen';
import { CityBoundsMapPicker, type CityBounds } from './CityBoundsMapPicker';
import {
  useAdminServiceCities,
  useCreateAdminServiceCity,
  useUpdateAdminServiceCity,
} from './hooks';
import { getAdminErrorMessage, getSectionState } from './selectors';
import type { AdminServiceCity, AdminServiceTier } from './types';

const TIER_OPTIONS: { value: AdminServiceTier; label: string }[] = [
  { value: 'tier1', label: 'Tier 1 (Mumbai pricing)' },
  { value: 'tier2', label: 'Tier 2 (Chandrapur pricing)' },
];

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function AdminCitiesScreen() {
  const user = useAuthStore((state) => state.user);
  const superStaff = isSuperStaff(user);
  const query = useAdminServiceCities(true);
  const create = useCreateAdminServiceCity();
  const update = useUpdateAdminServiceCity();

  const cities = query.data ?? [];
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slug, setSlug] = useState('');
  const [label, setLabel] = useState('');
  const [hint, setHint] = useState('');
  const [tier, setTier] = useState<AdminServiceTier>('tier1');
  const [keywords, setKeywords] = useState('');
  const [minLat, setMinLat] = useState('');
  const [maxLat, setMaxLat] = useState('');
  const [minLng, setMinLng] = useState('');
  const [maxLng, setMaxLng] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const state = getSectionState({
    isPending: query.isPending,
    isError: query.isError,
    isEmpty: cities.length === 0,
  });

  const editing = useMemo(
    () => cities.find((item) => item.id === editingId) ?? null,
    [cities, editingId],
  );

  const mapBounds = useMemo((): CityBounds | null => {
    const south = parseOptionalNumber(minLat);
    const north = parseOptionalNumber(maxLat);
    const west = parseOptionalNumber(minLng);
    const east = parseOptionalNumber(maxLng);
    if (south == null || north == null || west == null || east == null) {
      return null;
    }
    return {
      minLat: Math.min(south, north),
      maxLat: Math.max(south, north),
      minLng: Math.min(west, east),
      maxLng: Math.max(west, east),
    };
  }, [minLat, maxLat, minLng, maxLng]);

  const applyMapBounds = (next: CityBounds) => {
    setMinLat(next.minLat.toFixed(5));
    setMaxLat(next.maxLat.toFixed(5));
    setMinLng(next.minLng.toFixed(5));
    setMaxLng(next.maxLng.toFixed(5));
  };

  const clearMapBounds = () => {
    setMinLat('');
    setMaxLat('');
    setMinLng('');
    setMaxLng('');
  };

  const resetForm = () => {
    setEditingId(null);
    setSlug('');
    setLabel('');
    setHint('');
    setTier('tier1');
    setKeywords('');
    setMinLat('');
    setMaxLat('');
    setMinLng('');
    setMaxLng('');
    setActive(true);
    setFormError(null);
  };

  const startEdit = (item: AdminServiceCity) => {
    setEditingId(item.id);
    setSlug(item.slug);
    setLabel(item.label);
    setHint(item.hint);
    setTier(item.tier);
    setKeywords(item.keywords.join(', '));
    setMinLat(item.minLat == null ? '' : String(item.minLat));
    setMaxLat(item.maxLat == null ? '' : String(item.maxLat));
    setMinLng(item.minLng == null ? '' : String(item.minLng));
    setMaxLng(item.maxLng == null ? '' : String(item.maxLng));
    setActive(item.isActive);
    setFormError(null);
  };

  const onSave = () => {
    if (!superStaff) {
      setFormError('Only a super admin can manage cities.');
      return;
    }
    const nextLabel = label.trim();
    if (!nextLabel) {
      setFormError('Enter a city name.');
      return;
    }
    const keywordList = keywords
      .split(/[,;\n]/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    const bounds = {
      minLat: parseOptionalNumber(minLat),
      maxLat: parseOptionalNumber(maxLat),
      minLng: parseOptionalNumber(minLng),
      maxLng: parseOptionalNumber(maxLng),
    };
    setFormError(null);

    if (editingId) {
      update.mutate(
        {
          id: editingId,
          label: nextLabel,
          hint: hint.trim(),
          tier,
          keywords: keywordList,
          ...bounds,
          isActive: active,
        },
        {
          onError: (error) => setFormError(getAdminErrorMessage(error)),
          onSuccess: () => resetForm(),
        },
      );
      return;
    }

    const nextSlug = slug.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_-]{1,63}$/.test(nextSlug)) {
      setFormError('Slug must be lowercase letters/numbers (e.g. chennai).');
      return;
    }
    create.mutate(
      {
        slug: nextSlug,
        label: nextLabel,
        hint: hint.trim(),
        tier,
        keywords: keywordList,
        ...bounds,
        isActive: active,
      },
      {
        onError: (error) => setFormError(getAdminErrorMessage(error)),
        onSuccess: () => resetForm(),
      },
    );
  };

  if (!superStaff) {
    return (
      <AdminScreen title="Cities" subtitle="Only a super admin can manage service cities.">
        <Text style={styles.blocked}>Ask a super admin to add or update cities and tiers.</Text>
      </AdminScreen>
    );
  }

  return (
    <AdminScreen
      title="Cities"
      subtitle="Add service cities and set membership pricing tier. City admins are scoped to these cities."
    >
      <AdminQueryView
        state={state}
        error={query.error}
        loadingMessage="Loading cities…"
        emptyTitle="No cities"
        emptyMessage="No service cities yet."
        onRetry={() => query.refetch()}
      >
        <View style={styles.list}>
          {cities.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => startEdit(item)}
              style={({ pressed }) => [styles.row, pressed ? styles.pressed : null]}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.label}`}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>
                  {item.label} · {item.tier === 'tier2' ? 'Tier 2' : 'Tier 1'}
                </Text>
                <Text style={styles.rowMeta}>
                  {item.slug}
                  {item.hint ? ` · ${item.hint}` : ''}
                  {item.isActive ? '' : ' · Inactive'}
                </Text>
                {item.keywords.length ? (
                  <Text style={styles.rowMeta}>Keywords: {item.keywords.join(', ')}</Text>
                ) : null}
              </View>
              <Text style={styles.editLink}>{editingId === item.id ? 'Editing' : 'Edit'}</Text>
            </Pressable>
          ))}
        </View>
      </AdminQueryView>

      <View style={styles.form}>
        <Text style={styles.formTitle}>{editing ? `Edit ${editing.label}` : 'Add city'}</Text>
        {editing ? null : (
          <TextField
            label="Slug"
            value={slug}
            onChangeText={setSlug}
            autoCapitalize="none"
            placeholder="chennai"
          />
        )}
        <TextField label="Name" value={label} onChangeText={setLabel} placeholder="Chennai" />
        <TextField
          label="Hint / areas"
          value={hint}
          onChangeText={setHint}
          placeholder="Adyar, Anna Nagar"
        />
        <AdminFilterChips
          label="Pricing tier"
          value={tier}
          options={TIER_OPTIONS}
          onChange={(next) => next && setTier(next)}
          allowAll={false}
        />
        <TextField
          label="Keywords (comma-separated)"
          value={keywords}
          onChangeText={setKeywords}
          placeholder="chennai, adyar, t nagar"
          autoCapitalize="none"
        />
        <CityBoundsMapPicker
          bounds={mapBounds}
          onChange={applyMapBounds}
          onClear={clearMapBounds}
        />
        <View style={styles.boundsRow}>
          <View style={styles.boundsField}>
            <TextField label="Min lat" value={minLat} onChangeText={setMinLat} keyboardType="decimal-pad" />
          </View>
          <View style={styles.boundsField}>
            <TextField label="Max lat" value={maxLat} onChangeText={setMaxLat} keyboardType="decimal-pad" />
          </View>
        </View>
        <View style={styles.boundsRow}>
          <View style={styles.boundsField}>
            <TextField label="Min lng" value={minLng} onChangeText={setMinLng} keyboardType="decimal-pad" />
          </View>
          <View style={styles.boundsField}>
            <TextField label="Max lng" value={maxLng} onChangeText={setMaxLng} keyboardType="decimal-pad" />
          </View>
        </View>
        <AdminFilterChips
          label="Status"
          value={active ? 'active' : 'inactive'}
          options={[
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
          ]}
          onChange={(next) => setActive(next === 'active')}
          allowAll={false}
        />
        {formError ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {formError}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <PrimaryButton
            label={editing ? 'Save city' : 'Add city'}
            fullWidth={false}
            loading={create.isPending || update.isPending}
            onPress={onSave}
          />
          {editing ? (
            <SecondaryButton label="Cancel" fullWidth={false} onPress={resetForm} />
          ) : null}
        </View>
      </View>
    </AdminScreen>
  );
}

const styles = StyleSheet.create({
  blocked: {
    ...typography.body,
    color: colors.textMuted,
  },
  list: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pressed: {
    backgroundColor: colors.primarySoft,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  rowMeta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  editLink: {
    ...typography.caption,
    color: colors.primary,
  },
  form: {
    marginTop: spacing.lg,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  formTitle: {
    ...typography.subtitle,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  boundsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  boundsField: {
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  error: {
    ...typography.caption,
    color: colors.emergency,
  },
});
