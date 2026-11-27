import { StyleSheet, Text, View } from 'react-native';
import { SectionHeader } from '@/components';
import { colors, radius, shadows, spacing, typography } from '@/constants/theme';
import { taskDisplayName, taskStatusLabel } from '@/features/care/selectors';
import type { VisitTask } from '@/features/care/types';

interface VisitTaskChecklistProps {
  tasks: VisitTask[];
  /** When true, show an empty placeholder instead of hiding the section. */
  showEmpty?: boolean;
}

export function VisitTaskChecklist({ tasks, showEmpty = false }: VisitTaskChecklistProps) {
  if (tasks.length === 0 && !showEmpty) {
    return null;
  }

  const completed = tasks.filter((task) => task.isCompleted).length;

  return (
    <>
      <SectionHeader title="Care tasks" />
      <View style={[styles.block, shadows.card]}>
        {tasks.length === 0 ? (
          <Text style={styles.empty}>Task log will appear here after staff start this visit.</Text>
        ) : (
          <View style={styles.list}>
            <Text style={styles.summary}>
              {completed}/{tasks.length} completed
            </Text>
            {tasks.map((task) => (
              <View key={task.id} style={styles.row} accessibilityRole="text">
                <Text style={styles.name}>{taskDisplayName(task)}</Text>
                <Text
                  style={[styles.status, task.isCompleted ? styles.statusDone : styles.statusPending]}
                >
                  {taskStatusLabel(task.isCompleted)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  block: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.xxl,
  },
  empty: {
    ...typography.body,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing.md,
  },
  summary: {
    ...typography.caption,
    color: colors.textMuted,
  },
  row: {
    gap: 2,
  },
  name: {
    ...typography.bodyStrong,
    color: colors.text,
  },
  status: {
    ...typography.caption,
  },
  statusDone: {
    color: colors.safe,
  },
  statusPending: {
    color: colors.textSecondary,
  },
});
