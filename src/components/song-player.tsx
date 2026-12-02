import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { colors, shadow } from '@/constants/theme';
import { parseSongUrl, youtubeSearchUrl } from '@/lib/song';

import { AppText } from './ui';

/** Native: a card that opens the song in YouTube / Spotify. (Web embeds a player — see song-player.web.tsx.) */
export function SongPlayer({ title, url }: { title?: string; url?: string }) {
  const link = parseSongUrl(url);
  const target = link?.openUrl ?? url ?? (title ? youtubeSearchUrl(title) : undefined);
  if (!title && !target) return null;

  return (
    <Pressable
      onPress={() => target && Linking.openURL(target)}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel="Play our song">
      <View style={styles.play}>
        <Ionicons name={link || url ? 'play' : 'search'} size={20} color={colors.onAccent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color={colors.textSecondary}>
          Our song{link ? ` · ${link.kind === 'youtube' ? 'YouTube' : 'Spotify'}` : ''}
        </AppText>
        <AppText variant="bodyBold">{title || 'Listen'}</AppText>
      </View>
      <Ionicons name={link?.kind === 'spotify' ? 'musical-notes' : 'logo-youtube'} size={20} color={colors.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.surface,
    ...shadow,
  },
  play: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
