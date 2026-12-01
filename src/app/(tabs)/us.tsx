import Ionicons from '@expo/vector-icons/Ionicons';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText, Button, Card, CoupleAvatars } from '@/components/ui';
import { couple } from '@/config';
import { colors, spacing } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { formatDate, memoriesLabel } from '@/utils/date';

export default function UsScreen() {
  const { mode, session, chapters, memories, signOut, error } = useMemories();
  const photos = memories.reduce((n, m) => n + m.photos.length, 0);

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <CoupleAvatars size={72} />
          <AppText variant="titleLarge">{couple.names}</AppText>
          <AppText variant="caption" color={colors.textSecondary}>
            Together since {formatDate(couple.startDate)}
          </AppText>
        </View>

        <Card style={styles.stats}>
          <Stat value={String(chapters.length)} label="chapters" />
          <Stat value={String(memories.length)} label={memoriesLabel(memories.length).split(' ')[1]} />
          <Stat value={String(photos)} label="photos" />
        </Card>

        <Card style={styles.row}>
          <Ionicons
            name={mode === 'cloud' ? 'cloud-done-outline' : 'phone-portrait-outline'}
            size={22}
            color={colors.accent}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyBold">{mode === 'cloud' ? 'Synced with Supabase' : 'Local demo mode'}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {mode === 'cloud'
                ? `Signed in as ${session?.user.email ?? ''}`
                : 'Data stays on this device. Add Supabase keys to share with your partner.'}
            </AppText>
          </View>
        </Card>

        {error ? (
          <AppText variant="caption" color={colors.accent}>
            {error}
          </AppText>
        ) : null}

        {mode === 'cloud' && <Button label="Sign out" variant="secondary" onPress={signOut} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', flex: 1, gap: 2 }}>
      <AppText variant="titleLarge" color={colors.accent}>
        {value}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.screen, paddingTop: 24, paddingBottom: spacing.tabBarSpace, gap: 16 },
  hero: { alignItems: 'center', gap: 8, marginBottom: 8 },
  stats: { flexDirection: 'row', paddingVertical: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
});
