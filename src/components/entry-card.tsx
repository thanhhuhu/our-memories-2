import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, shadow } from '@/constants/theme';
import { useMemories, type Entry } from '@/data/store';
import { formatTime } from '@/utils/date';

import { AuthorAvatar } from './author';
import { AppText, MemoryPhoto } from './ui';

/** A diary entry in a list: who, preview of the text, a few photos, hearts & notes count. */
export function EntryCard({ entry, showDate }: { entry: Entry; showDate?: string }) {
  const { people, hearts, comments, me } = useMemories();
  const person = people[entry.userId];
  const heartCount = hearts.filter((h) => h.kind === 'entry' && h.targetId === entry.id).length;
  const liked = hearts.some((h) => h.kind === 'entry' && h.targetId === entry.id && h.userId === me);
  const noteCount = comments.filter((c) => c.kind === 'entry' && c.targetId === entry.id).length;
  const extra = entry.photos.length - 3;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/diary/[id]', params: { id: entry.id } })}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
      <View style={styles.head}>
        <AuthorAvatar userId={entry.userId} size={32} />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyBold">{person?.name ?? 'Someone'}</AppText>
          <AppText variant="label" color={colors.textSecondary}>
            {showDate ? `${showDate} · ` : ''}
            {formatTime(entry.createdAt)}
          </AppText>
        </View>
      </View>

      {entry.body ? (
        <AppText color={colors.text} numberOfLines={4}>
          {entry.body}
        </AppText>
      ) : null}

      {entry.photos.length > 0 && (
        <View style={styles.photos}>
          {entry.photos.slice(0, 3).map((p, i) => (
            <View key={p} style={styles.thumbWrap}>
              <MemoryPhoto path={p} tone="rose" radius={12} iconSize={18} style={styles.thumb} />
              {i === 2 && extra > 0 && (
                <View style={styles.more}>
                  <AppText variant="bodyBold" color={colors.onAccent}>
                    +{extra}
                  </AppText>
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      <View style={styles.foot}>
        <Ionicons name={liked ? 'heart' : 'heart-outline'} size={16} color={colors.accent} />
        <AppText variant="caption" color={colors.textSecondary}>
          {heartCount}
        </AppText>
        <Ionicons name="chatbubble-outline" size={15} color={colors.textSecondary} style={{ marginLeft: 8 }} />
        <AppText variant="caption" color={colors.textSecondary}>
          {noteCount}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 20, backgroundColor: colors.surface, ...shadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photos: { flexDirection: 'row', gap: 6 },
  thumbWrap: { flex: 1, aspectRatio: 1 },
  thumb: { width: '100%', height: '100%' },
  more: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 12,
    backgroundColor: 'rgba(61,44,46,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
