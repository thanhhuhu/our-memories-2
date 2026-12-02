import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, shadow } from '@/constants/theme';
import { parseSongUrl, youtubeSearchUrl } from '@/lib/song';

import { AppText } from './ui';

/** Web: plays YouTube / Spotify right inside the page with their official embed players. */
export function SongPlayer({ title, url }: { title?: string; url?: string }) {
  const link = parseSongUrl(url);
  const [width, setWidth] = useState(0);
  if (!title && !url) return null;

  const fallback = url || (title ? youtubeSearchUrl(title) : undefined);

  return (
    <View style={styles.card} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.header}>
        <Ionicons name={link?.kind === 'spotify' ? 'musical-notes' : 'logo-youtube'} size={20} color={colors.accent} />
        <View style={{ flex: 1 }}>
          <AppText variant="caption" color={colors.textSecondary}>
            Our song
          </AppText>
          {title ? <AppText variant="bodyBold">{title}</AppText> : null}
        </View>
        {!link && fallback ? (
          <Pressable onPress={() => window.open(fallback, '_blank', 'noopener')} hitSlop={8}>
            <AppText variant="caption" color={colors.accent}>
              {url ? 'Open' : 'Find on YouTube'}
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {link && width > 0 ? (
        <iframe
          title={title || 'Our song'}
          src={link.embedUrl}
          width={width - 24}
          height={link.kind === 'youtube' ? Math.round(((width - 24) * 9) / 16) : link.spotifyHeight}
          style={{ border: 0, borderRadius: 12, display: 'block' }}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 12, gap: 10, borderRadius: 18, backgroundColor: colors.surface, ...shadow },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
