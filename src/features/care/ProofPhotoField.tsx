import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, minTouchSize, radius, spacing, typography } from '@/constants/theme';
import { usesLabReportProof } from '@/features/services/servicePolicy';
import { ProofAttachmentPreview } from './ProofAttachmentPreview';
import { pickProofDocument, pickProofPhoto } from './proofPhoto';

type Props = {
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
  serviceSlug?: string | null;
};

export function ProofPhotoField({ value, onChange, required = false, serviceSlug }: Props) {
  const lab = usesLabReportProof(serviceSlug);
  const [error, setError] = useState<string | null>(null);

  const pick = async (source: 'camera' | 'library' | 'file') => {
    setError(null);
    try {
      const next = source === 'file' ? await pickProofDocument() : await pickProofPhoto(source);
      if (next) {
        onChange(next);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not attach that file.');
    }
  };

  const label = lab
    ? required
      ? 'Lab report or proof (required)'
      : 'Lab report or proof'
    : required
      ? 'Proof photo (required)'
      : 'Proof photo';
  const hint = lab
    ? 'Upload the lab report (PDF, Word, or photo), or a photo showing the test was done.'
    : required
      ? 'This service cannot be closed without a photo or report file.'
      : 'Optional photo or report file for this job.';

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.hint}>{hint}</Text>
      <View style={styles.row}>
        <Pressable
          onPress={() => void pick('camera')}
          accessibilityRole="button"
          accessibilityLabel="Take proof photo"
          style={styles.btn}
        >
          <Text style={styles.btnLabel}>Camera</Text>
        </Pressable>
        <Pressable
          onPress={() => void pick('library')}
          accessibilityRole="button"
          accessibilityLabel="Choose proof photo"
          style={styles.btn}
        >
          <Text style={styles.btnLabel}>Gallery</Text>
        </Pressable>
        <Pressable
          onPress={() => void pick('file')}
          accessibilityRole="button"
          accessibilityLabel="Attach PDF or Word report"
          style={styles.btn}
        >
          <Text style={styles.btnLabel}>PDF / Word</Text>
        </Pressable>
        {value ? (
          <Pressable onPress={() => onChange(null)} accessibilityRole="button" style={styles.btn}>
            <Text style={styles.btnLabel}>Remove</Text>
          </Pressable>
        ) : null}
      </View>
      <ProofAttachmentPreview value={value} emptyLabel="Nothing attached yet." />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.lg,
  },
  label: {
    ...typography.captionStrong,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  hint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  btn: {
    minHeight: minTouchSize,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLabel: {
    ...typography.captionStrong,
    color: colors.primary,
  },
  error: {
    ...typography.caption,
    color: colors.emergency,
    marginTop: spacing.sm,
  },
});
