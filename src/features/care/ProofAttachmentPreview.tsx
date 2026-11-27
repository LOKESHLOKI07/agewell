import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, minTouchSize, radius, spacing, typography } from '@/constants/theme';
import { describeProofAttachment, openProofAttachment } from './proofPhoto';

type Props = {
  value: string | null | undefined;
  emptyLabel?: string;
};

export function ProofAttachmentPreview({ value, emptyLabel = 'Nothing attached yet.' }: Props) {
  const meta = describeProofAttachment(value);
  if (!value || !meta) {
    return <Text style={styles.empty}>{emptyLabel}</Text>;
  }

  if (meta.kind === 'image') {
    return (
      <View style={styles.wrap}>
        <Image source={{ uri: value }} style={styles.image} accessibilityLabel="Attached proof photo" />
        <Text style={styles.caption}>{meta.label} attached</Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => void openProofAttachment(value)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${meta.label}`}
        style={styles.doc}
      >
        <Text style={styles.docTitle}>{meta.label} attached</Text>
        <Text style={styles.docHint}>Tap to open</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: spacing.sm,
  },
  empty: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  image: {
    width: '100%',
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  caption: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  doc: {
    minHeight: minTouchSize,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.primarySoft,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  docTitle: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  docHint: {
    ...typography.caption,
    color: colors.primary,
    marginTop: spacing.xs,
  },
});
