import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useMemories, type Person } from '@/data/store';

import { AppText, Avatar, CoupleAvatars, MemoryPhoto } from './ui';

/** A person's profile photo, or their coloured initial if they haven't uploaded one. */
export function PersonAvatar({ person, size = 40 }: { person: Person; size?: number }) {
  if (person.avatar) {
    return (
      <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, size / 18) }]}>
        <MemoryPhoto
          path={person.avatar}
          tone={person.tone}
          radius={size / 2}
          iconSize={size * 0.35}
          style={{ width: '100%', height: '100%' }}
        />
      </View>
    );
  }
  return <Avatar letter={person.initial} tone={person.tone} size={size} />;
}

/** Small avatar of whoever added something. Renders nothing for an unknown user. */
export function AuthorAvatar({ userId, size = 22 }: { userId?: string; size?: number }) {
  const { people } = useMemories();
  const person = userId ? people[userId] : undefined;
  if (!person) return null;
  return <PersonAvatar person={person} size={size} />;
}

/** "Added by Anh" chip for the memory detail screen. */
export function AuthorChip({ userId }: { userId?: string }) {
  const { people } = useMemories();
  const person = userId ? people[userId] : undefined;
  if (!person) return null;
  return (
    <View style={styles.chip}>
      <PersonAvatar person={person} size={20} />
      <AppText variant="caption" color={colors.accent}>
        Added by {person.name}
      </AppText>
    </View>
  );
}

/** The two of you, overlapping — real photos when available, initials otherwise. */
export function CouplePhotos({ size = 56 }: { size?: number }) {
  const { people } = useMemories();
  const list = Object.values(people);
  if (list.length < 2) return <CoupleAvatars size={size} />;
  return (
    <View style={{ flexDirection: 'row' }}>
      {list.slice(0, 2).map((p, i) => (
        <View key={p.id} style={i ? { marginLeft: -size * 0.3 } : null}>
          <PersonAvatar person={p} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { overflow: 'hidden', borderColor: colors.surface, backgroundColor: colors.soft },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingRight: 12,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: colors.soft,
  },
});
