import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, shadow } from '@/constants/theme';

import { AppText, type IconName } from './ui';

const TABS: Record<string, { label: string; icon: IconName; iconActive: IconName }> = {
  home: { label: 'Home', icon: 'home-outline', iconActive: 'home' },
  journey: { label: 'Journey', icon: 'time-outline', iconActive: 'time' },
  bucket: { label: 'Wishes', icon: 'checkbox-outline', iconActive: 'checkbox' },
  us: { label: 'Us', icon: 'heart-outline', iconActive: 'heart' },
};

/** Floating pill tab bar with a centre "+" button (matches the Figma "Tab Bar" component). */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const items = state.routes.map((route, index) => {
    const tab = TABS[route.name];
    if (!tab) return null;
    const focused = state.index === index;
    const color = focused ? colors.accent : colors.textSecondary;

    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };

    return (
      <Pressable
        key={route.key}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        style={styles.item}>
        <Ionicons name={focused ? tab.iconActive : tab.icon} size={24} color={color} />
        <AppText variant="label" color={color}>
          {tab.label}
        </AppText>
      </Pressable>
    );
  });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom - 6, 12) }]}>
      <View style={styles.bar}>
        {items.slice(0, 2)}
        <Pressable
          onPress={() => router.push('/new-memory')}
          accessibilityRole="button"
          accessibilityLabel="Add memory"
          style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.94 }] }]}>
          <Ionicons name="add" size={30} color={colors.onAccent} />
        </Pressable>
        {items.slice(2)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16 },
  bar: {
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    ...shadow,
  },
  item: { alignItems: 'center', gap: 4, minWidth: 52 },
  add: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
