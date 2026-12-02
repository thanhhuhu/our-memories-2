import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AuthorAvatar, CouplePhotos, PersonAvatar } from '@/components/author';
import { AppText, Button, Card, IconButton, MemoryPhoto, SectionHeader } from '@/components/ui';
import { OnThisDay } from '@/components/on-this-day';
import { couple } from '@/config';
import { colors, shadow, spacing } from '@/constants/theme';
import { byDateDesc, useMemories } from '@/data/store';
import {
  breakdown,
  daysBetween,
  formatDate,
  formatNumber,
  greeting,
  nextAnniversary,
  ordinal,
  parseISO,
  today,
} from '@/utils/date';

export default function HomeScreen() {
  const { memories, people, me } = useMemories();
  const now = today();
  const days = daysBetween(parseISO(couple.startDate), now);
  const { years, months, days: d } = breakdown(couple.startDate, now);
  const next = nextAnniversary(couple.startDate, now);
  const recent = [...memories].sort(byDateDesc).slice(0, 6);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={{ gap: 2 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {greeting()}
            </AppText>
            <AppText variant="titleLarge">{couple.names}</AppText>
          </View>
          <Pressable onPress={() => router.navigate('/us')} accessibilityRole="button" accessibilityLabel="Profile & settings" hitSlop={6}>
            {people[me] ? (
              <PersonAvatar person={people[me]} size={44} />
            ) : (
              <IconButton icon="person-circle-outline" elevated onPress={() => router.navigate('/us')} />
            )}
          </Pressable>
        </View>

        {/* Days together */}
        <LinearGradient colors={['#EBA6AE', colors.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <Ionicons name="heart" size={150} color="rgba(255,255,255,0.14)" style={styles.heroDeco} />
          <View style={styles.row}>
            <CouplePhotos size={32} />
            <AppText variant="bodyBold" color={colors.onAccent}>
              Together for
            </AppText>
          </View>
          <View style={[styles.row, { alignItems: 'baseline', gap: 8 }]}>
            <AppText variant="hero" color={colors.onAccent}>
              {formatNumber(days)}
            </AppText>
            <AppText variant="titleSerif" color={colors.onAccent}>
              days
            </AppText>
          </View>
          <AppText variant="caption" color={colors.onAccent} style={{ opacity: 0.9 }}>
            Since {formatDate(couple.startDate)} · {years} yrs {months} mos {d} days
          </AppText>
        </LinearGradient>

        {/* Upcoming anniversary */}
        <Card style={styles.anniversary}>
          <View style={styles.annIcon}>
            <Ionicons name="calendar-outline" size={22} color={colors.accent} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyBold">Our {ordinal(next.years)} anniversary</AppText>
            <AppText variant="caption" color={colors.accent}>
              {formatDate(next.date)} · {next.daysLeft === 0 ? 'today!' : `in ${next.daysLeft} days`}
            </AppText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
        </Card>

        <OnThisDay />

        <SectionHeader title="Recent memories" action="See all" onAction={() => router.navigate('/journey')} />

        {recent.length === 0 && (
          <Card style={styles.empty}>
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              No memories yet. Let&apos;s save the first one!
            </AppText>
            <Button label="Add a memory" onPress={() => router.push('/new-memory')} />
          </Card>
        )}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.tiles}>
          {recent.map((m) => (
            <Pressable
              key={m.id}
              onPress={() => router.push({ pathname: '/memory/[id]', params: { id: m.id } })}
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.85 }]}>
              <View>
                <MemoryPhoto path={m.photos[0]} tone={m.tone} radius={20} style={{ width: 150, height: 180 }} />
                <View style={styles.tileAuthor}>
                  <AuthorAvatar userId={m.createdBy} size={26} />
                </View>
              </View>
              <AppText variant="bodyBold" numberOfLines={1}>
                {m.title}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {formatDate(m.date)}
              </AppText>
            </Pressable>
          ))}
        </ScrollView>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: spacing.tabBarSpace, gap: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  hero: { borderRadius: 28, padding: 24, gap: 6, overflow: 'hidden', ...shadow },
  heroDeco: { position: 'absolute', right: -10, top: -14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  anniversary: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  bleed: { marginHorizontal: -spacing.screen },
  empty: { padding: 20, gap: 14 },
  tiles: { paddingHorizontal: spacing.screen, gap: 14 },
  tile: { width: 150, gap: 6 },
  tileAuthor: { position: 'absolute', left: 8, top: 8 },
  annIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
