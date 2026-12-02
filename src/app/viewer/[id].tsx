import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui';
import { ZoomablePhoto } from '@/components/zoomable-photo';
import { colors } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { downloadPhoto } from '@/lib/download';
import { notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';

/** Full-screen photo viewer: swipe between photos, pinch / double-tap to zoom. */
export default function PhotoViewerScreen() {
  const { id, index, kind } = useLocalSearchParams<{ id: string; index?: string; kind?: 'memory' | 'entry' }>();
  const { memories, entries, people } = useMemories();
  const insets = useSafeAreaInsets();
  const memory = kind === 'entry' ? undefined : memories.find((m) => m.id === id);
  const entry = kind === 'entry' ? entries.find((e) => e.id === id) : undefined;
  const photos = memory?.photos ?? entry?.photos ?? [];
  const baseName = memory?.title ?? (entry ? `diary-${entry.date}-${people[entry.userId]?.name ?? ''}` : 'photo');
  const [saving, setSaving] = useState(false);

  const download = async () => {
    const path = photos[page];
    if (!path || saving) return;
    setSaving(true);
    try {
      await downloadPhoto(path, photos.length > 1 ? `${baseName}-${page + 1}` : baseName);
    } catch (e) {
      notify('Could not download', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [page, setPage] = useState(() => Math.min(Number(index) || 0, Math.max(photos.length - 1, 0)));
  const [zoomed, setZoomed] = useState(false);
  const positioned = useRef(false);

  // Jump to the tapped photo once we know the screen width.
  useEffect(() => {
    if (size.width > 0 && !positioned.current) {
      positioned.current = true;
      scrollRef.current?.scrollTo({ x: page * size.width, animated: false });
    }
  }, [size.width, page]);

  const goTo = (p: number) => {
    const next = Math.max(0, Math.min(photos.length - 1, p));
    setPage(next);
    scrollRef.current?.scrollTo({ x: next * size.width, animated: true });
  };

  const close = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  return (
    <View style={styles.screen} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <StatusBar style="light" />
      {size.width > 0 && photos.length > 0 && (
        <ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          scrollEnabled={!zoomed}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const p = Math.round(e.nativeEvent.contentOffset.x / size.width);
            if (p !== page) setPage(p);
          }}>
          {photos.map((path, i) => (
            <ZoomablePhoto
              key={path}
              path={path}
              width={size.width}
              height={size.height}
              active={i === page}
              onZoomChange={setZoomed}
            />
          ))}
        </ScrollView>
      )}

      {photos.length === 0 && (
        <View style={styles.center}>
          <AppText color={colors.onAccent}>No photos.</AppText>
        </View>
      )}

      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable onPress={close} hitSlop={10} style={styles.btn} accessibilityLabel="Close">
          <Ionicons name="close" size={24} color={colors.onAccent} />
        </Pressable>
        {photos.length > 1 && (
          <View style={styles.counter}>
            <AppText variant="caption" color={colors.onAccent}>
              {page + 1} / {photos.length}
            </AppText>
          </View>
        )}
        {photos.length > 0 ? (
          <Pressable onPress={download} hitSlop={10} style={styles.btn} accessibilityLabel="Download photo" disabled={saving}>
            {saving ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <Ionicons name="download-outline" size={22} color={colors.onAccent} />
            )}
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {/* Desktop browsers have no swipe: show arrows. */}
      {Platform.OS === 'web' && photos.length > 1 && !zoomed && (
        <>
          {page > 0 && (
            <Pressable onPress={() => goTo(page - 1)} style={[styles.btn, styles.arrow, { left: 12 }]} accessibilityLabel="Previous photo">
              <Ionicons name="chevron-back" size={24} color={colors.onAccent} />
            </Pressable>
          )}
          {page < photos.length - 1 && (
            <Pressable onPress={() => goTo(page + 1)} style={[styles.btn, styles.arrow, { right: 12 }]} accessibilityLabel="Next photo">
              <Ionicons name="chevron-forward" size={24} color={colors.onAccent} />
            </Pressable>
          )}
        </>
      )}

      {!zoomed && (
        <View style={[styles.hint, { bottom: insets.bottom + 18 }]} pointerEvents="none">
          <AppText variant="label" color="rgba(255,255,255,0.6)">
            Pinch or double-tap to zoom
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0E0A0B' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  btn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.14)' },
  arrow: { position: 'absolute', top: '50%', marginTop: -20 },
  hint: { position: 'absolute', alignSelf: 'center' },
});
