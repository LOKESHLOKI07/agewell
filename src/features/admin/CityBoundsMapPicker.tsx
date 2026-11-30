import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Icon } from '@/components/ui';
import { colors, minTouchSize, radius, spacing, typography } from '@/constants/theme';
import { searchPlaces, type PlaceSearchHit } from '@/features/profile/placeSearch';
import { CITY_BOUNDS_MAP_HTML } from './cityBoundsMapHtml';

export type CityBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

type Props = {
  bounds: CityBounds | null;
  onChange: (bounds: CityBounds) => void;
  onClear: () => void;
};

type BoundsWindow = Window & {
  setCityBounds?: (minLat: number, maxLat: number, minLng: number, maxLng: number, fit?: boolean) => void;
  clearCityBoundsVisual?: () => void;
  placeCityAround?: (lat: number, lng: number, pad?: number) => void;
};

const SEARCH_DEBOUNCE_MS = 400;

function formatCoord(value: number): string {
  return value.toFixed(5);
}

export function CityBoundsMapPicker({ bounds, onChange, onClear }: Props) {
  const webRef = useRef<WebView>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const searchSeq = useRef(0);
  const [mapReady, setMapReady] = useState(false);
  const lastInjected = useRef<string>('');
  const [search, setSearch] = useState('');
  const [hits, setHits] = useState<PlaceSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  const boundsKey = useMemo(() => {
    if (!bounds) return '';
    return [bounds.minLat, bounds.maxLat, bounds.minLng, bounds.maxLng]
      .map((n) => n.toFixed(5))
      .join('|');
  }, [bounds]);

  const mapWindow = useCallback((): BoundsWindow | null => {
    if (Platform.OS !== 'web') return null;
    return iframeRef.current?.contentWindow as BoundsWindow | null;
  }, []);

  const injectBounds = useCallback(
    (next: CityBounds | null) => {
      const script = next
        ? `window.setCityBounds && window.setCityBounds(${next.minLat}, ${next.maxLat}, ${next.minLng}, ${next.maxLng}, true); true;`
        : `window.clearCityBoundsVisual && window.clearCityBoundsVisual(); true;`;
      if (Platform.OS === 'web') {
        const win = mapWindow();
        try {
          if (next) {
            win?.setCityBounds?.(next.minLat, next.maxLat, next.minLng, next.maxLng, true);
          } else {
            win?.clearCityBoundsVisual?.();
          }
        } catch {
          // iframe not ready yet
        }
        return;
      }
      webRef.current?.injectJavaScript(script);
    },
    [mapWindow],
  );

  const injectPlaceAround = useCallback(
    (lat: number, lng: number) => {
      const script = `window.placeCityAround && window.placeCityAround(${lat}, ${lng}, 0.06); true;`;
      if (Platform.OS === 'web') {
        try {
          mapWindow()?.placeCityAround?.(lat, lng, 0.06);
        } catch {
          // iframe not ready yet
        }
        return;
      }
      webRef.current?.injectJavaScript(script);
    },
    [mapWindow],
  );

  useEffect(() => {
    if (!mapReady) return;
    if (boundsKey === lastInjected.current) return;
    lastInjected.current = boundsKey;
    injectBounds(bounds);
  }, [bounds, boundsKey, injectBounds, mapReady]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setHits([]);
      setSearching(false);
      return undefined;
    }
    const seq = ++searchSeq.current;
    setSearching(true);
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const results = await searchPlaces(q);
          if (seq !== searchSeq.current) return;
          setHits(results);
        } catch {
          if (seq !== searchSeq.current) return;
          setHits([]);
        } finally {
          if (seq === searchSeq.current) setSearching(false);
        }
      })();
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const handleMessage = useCallback(
    (raw: string) => {
      try {
        const payload = JSON.parse(raw) as {
          type?: string;
          minLat?: number;
          maxLat?: number;
          minLng?: number;
          maxLng?: number;
          reason?: string;
        };
        if (payload.type === 'ready') {
          setMapReady(true);
          return;
        }
        if (payload.type === 'cleared') {
          return;
        }
        if (
          payload.type === 'bounds' &&
          payload.reason === 'user' &&
          [payload.minLat, payload.maxLat, payload.minLng, payload.maxLng].every(
            (n) => typeof n === 'number' && Number.isFinite(n),
          )
        ) {
          const next = {
            minLat: payload.minLat as number,
            maxLat: payload.maxLat as number,
            minLng: payload.minLng as number,
            maxLng: payload.maxLng as number,
          };
          lastInjected.current = [next.minLat, next.maxLat, next.minLng, next.maxLng]
            .map((n) => n.toFixed(5))
            .join('|');
          onChange(next);
        }
      } catch {
        // Ignore malformed map messages.
      }
    },
    [onChange],
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onWindowMessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      if (iframeRef.current && event.source && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      handleMessage(event.data);
    };
    window.addEventListener('message', onWindowMessage);
    return () => window.removeEventListener('message', onWindowMessage);
  }, [handleMessage]);

  const onPickHit = (hit: PlaceSearchHit) => {
    setSearch(hit.label);
    setHits([]);
    injectPlaceAround(hit.latitude, hit.longitude);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.title}>Service area on map</Text>
        <Text style={styles.hint}>Search a city, then drag SW / NE pins to fine-tune the box.</Text>
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchRow}>
          <Icon name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search city or area (e.g. Chennai)"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
            autoCorrect={false}
            style={styles.searchInput}
            accessibilityLabel="Search place for map"
          />
          {searching ? <ActivityIndicator color={colors.primary} /> : null}
          {search.trim() && !searching ? (
            <Pressable
              onPress={() => {
                setSearch('');
                setHits([]);
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <Text style={styles.clearSearch}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
        {hits.length ? (
          <View style={styles.suggestBox}>
            <FlatList
              data={hits}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              style={styles.suggestList}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => onPickHit(item)}
                  style={({ pressed }) => [styles.suggestRow, pressed ? styles.pressed : null]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  <Icon name="location" size={16} color={colors.primary} />
                  <Text style={styles.suggestText} numberOfLines={2}>
                    {item.label}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.mapShell}>
        {Platform.OS === 'web' ? (
          <iframe
            ref={(el) => {
              iframeRef.current = el;
            }}
            title="City bounds map"
            srcDoc={CITY_BOUNDS_MAP_HTML}
            style={webIframeStyle}
          />
        ) : (
          <WebView
            ref={webRef}
            style={styles.map}
            originWhitelist={['*']}
            source={{ html: CITY_BOUNDS_MAP_HTML, baseUrl: 'https://tile.openstreetmap.org' }}
            javaScriptEnabled
            domStorageEnabled
            mixedContentMode="always"
            setSupportMultipleWindows={false}
            onMessage={(event) => handleMessage(event.nativeEvent.data)}
          />
        )}
      </View>
      <View style={styles.footer}>
        <Text style={styles.coords} accessibilityLiveRegion="polite">
          {bounds
            ? `Box ${formatCoord(bounds.minLat)}–${formatCoord(bounds.maxLat)}, ${formatCoord(bounds.minLng)}–${formatCoord(bounds.maxLng)}`
            : 'No GPS box set — keywords only'}
        </Text>
        <View style={styles.footerActions}>
          <Pressable
            onPress={() => {
              lastInjected.current = '';
              onClear();
              injectBounds(null);
            }}
            style={({ pressed }) => [styles.clearBtn, pressed ? styles.pressed : null]}
            accessibilityRole="button"
            accessibilityLabel="Clear map bounds"
          >
            <Text style={styles.clearLabel}>Clear box</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const webIframeStyle = {
  width: '100%',
  height: '100%',
  border: '0',
} as const;

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  header: {
    gap: 2,
  },
  title: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  hint: {
    ...typography.caption,
    color: colors.textMuted,
  },
  searchWrap: {
    zIndex: 2,
    gap: spacing.xs,
  },
  searchRow: {
    minHeight: minTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
    paddingVertical: spacing.sm,
  },
  clearSearch: {
    ...typography.caption,
    color: colors.primary,
  },
  suggestBox: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    maxHeight: 180,
    overflow: 'hidden',
  },
  suggestList: {
    maxHeight: 180,
  },
  suggestRow: {
    minHeight: minTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  suggestText: {
    flex: 1,
    ...typography.body,
    color: colors.text,
  },
  mapShell: {
    height: 280,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  map: {
    flex: 1,
  },
  footer: {
    gap: spacing.xs,
  },
  coords: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  footerActions: {
    flexDirection: 'row',
  },
  clearBtn: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  clearLabel: {
    ...typography.caption,
    color: colors.text,
  },
  pressed: {
    backgroundColor: colors.primarySoft,
  },
});
