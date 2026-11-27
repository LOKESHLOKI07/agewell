import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Avatar } from '@/components/ui';
import { colors, minTouchSize, spacing, typography } from '@/constants/theme';
import { NotificationBell } from '@/features/notifications/components/NotificationBell';
import { getGreeting } from '@/utils/greeting';

interface StaffHomeHeaderProps {
  name: string | null | undefined;
  roleLabel: string;
  accent: string;
  unreadCount?: number;
  photoUri?: string | null;
  profileHref?: string;
  ringAvatar?: boolean;
}

export function StaffHomeHeader({
  name,
  roleLabel,
  accent,
  unreadCount = 0,
  photoUri,
  profileHref = '/(care)/profile',
  ringAvatar = false,
}: StaffHomeHeaderProps) {
  const firstName = name?.trim().split(/\s+/)[0] || 'there';
  const greeting = `${getGreeting()}, ${firstName}`;

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => router.push(profileHref as Href)}
          accessibilityRole="button"
          accessibilityLabel="Open profile"
          style={styles.avatarPress}
        >
          <View style={[styles.avatarRing, ringAvatar ? { borderColor: accent } : null]}>
            <Avatar name={name} imageUri={photoUri} size={ringAvatar ? 48 : 52} />
          </View>
        </Pressable>
        <View style={styles.bellSlot}>
          <NotificationBell unreadCount={unreadCount} />
        </View>
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.greeting} numberOfLines={1}>
          {greeting}
        </Text>
        <Text style={[styles.role, { color: accent }]} numberOfLines={1}>
          {roleLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: minTouchSize,
  },
  avatarPress: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRing: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  bellSlot: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  textBlock: {
    minWidth: 0,
    paddingRight: spacing.xs,
  },
  greeting: {
    ...typography.heading,
    color: colors.text,
  },
  role: {
    ...typography.captionStrong,
    marginTop: 2,
  },
});
