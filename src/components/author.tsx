import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useMemories } from '@/data/store';

import { AppText, Avatar } from './ui';

/** Small avatar of whoever added a memory. Renders nothing in local mode / unknown user. */
export function AuthorAvatar({ userId, size = 22 }: { userId?: string; size?: number }) {
  const { people } = useMemories();
  const person = userId ? people[userId] : undefined;
  if (!person) return null;
  return <Avatar letter={person.initial} tone={person.tone} size={size} />;
}

/** "Added by Anh" chip for the memory detail screen. */
export function AuthorChip({ userId }: { userId?: string }) {
  const { people } = useMemories();
  const person = userId ? people[userId] : undefined;
  if (!person) return null;
  return (
    <View style={styles.chip}>
      <Avatar letter={person.initial} tone={person.tone} size={20} />
      <AppText variant="caption" color={colors.accent}>
        Added by {person.name}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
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
