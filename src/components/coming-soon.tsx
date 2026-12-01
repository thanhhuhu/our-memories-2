import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/constants/theme';

import { AppText, type IconName } from './ui';

export function ComingSoon({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={36} color={colors.accent} />
      </View>
      <AppText variant="titleLarge">{title}</AppText>
      <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
        {text}
      </AppText>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 40,
    paddingBottom: spacing.tabBarSpace,
  },
  icon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
});
