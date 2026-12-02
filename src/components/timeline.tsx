import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, shadow } from '@/constants/theme';
import type { Chapter, Memory } from '@/data/store';
import { formatDate, formatRange, memoriesLabel } from '@/utils/date';

import { AuthorAvatar } from './author';
import { AppText, MemoryPhoto } from './ui';

/** Vertical rail (line – dot – line) with content on the right. */
export function TimelineRow({ children, dotOffset = 37, last }: { children: ReactNode; dotOffset?: number; last?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={styles.rail}>
        <View style={[styles.line, { height: dotOffset }]} />
        <View style={styles.dot} />
        <View style={[styles.line, { flex: 1 }, last && { opacity: 0 }]} />
      </View>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

export function ChapterCard({
  chapter,
  count,
  coverPath,
  onPress,
}: {
  chapter: Chapter;
  count: number;
  coverPath?: string;
  onPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chapterCard, pressed && { opacity: 0.9 }]}>
      <MemoryPhoto path={coverPath} tone={chapter.tone} radius={0} style={{ height: 150 }} />
      <View style={styles.chapterInfo}>
        <AppText variant="titleSerif">{chapter.title}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {formatRange(chapter.startDate, chapter.endDate)}
        </AppText>
        <View style={styles.countRow}>
          <Ionicons name="heart" size={14} color={colors.accent} />
          <AppText variant="caption" color={colors.accent}>
            {memoriesLabel(count)}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

export function MemoryRow({ memory, onPress }: { memory: Memory; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.memoryCard, pressed && { opacity: 0.9 }]}>
      <View>
        <MemoryPhoto path={memory.photos[0]} tone={memory.tone} radius={14} iconSize={22} style={{ width: 64, height: 64 }} />
        <View style={styles.author}>
          <AuthorAvatar userId={memory.createdBy} size={22} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="bodyBold">{memory.title}</AppText>
        <AppText variant="caption" color={colors.textSecondary}>
          {formatDate(memory.date)} · {memory.location}
        </AppText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  rail: { width: 16, alignItems: 'center' },
  line: { width: 2, backgroundColor: colors.primary, opacity: 0.5 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  content: { flex: 1, paddingBottom: 16 },
  chapterCard: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden', ...shadow },
  chapterInfo: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 18, gap: 6 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  author: { position: 'absolute', right: -6, bottom: -6 },
  memoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.surface,
    ...shadow,
  },
});
