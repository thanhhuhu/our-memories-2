import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { couple } from '@/config';
import { colors, fonts } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { formatDate } from '@/utils/date';

import { AppText, Button, CoupleAvatars } from './ui';

/** 01 · Unlock — sign in with one of your two Supabase accounts. */
export function LoginScreen() {
  const { signIn } = useMemories();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email || !password) return;
    setBusy(true);
    setError(null);
    const err = await signIn(email.trim(), password);
    setBusy(false);
    if (err) setError(err === 'Invalid login credentials' ? 'Wrong email or password' : err);
  };

  return (
    <LinearGradient colors={['#FBE0E2', colors.bg]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.hero}>
            <CoupleAvatars size={88} />
            <AppText variant="hero" style={{ marginTop: 10 }}>
              Our Memories
            </AppText>
            <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
              A home for all our days together
            </AppText>
            <View style={styles.since}>
              <Ionicons name="heart" size={14} color={colors.accent} />
              <AppText variant="caption" color={colors.accent}>
                {couple.names} · since {formatDate(couple.startDate)}
              </AppText>
            </View>
          </View>

          <View style={styles.form}>
            <View style={styles.field}>
              <Ionicons name="mail-outline" size={20} color={colors.accent} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                style={styles.input}
              />
            </View>
            <View style={styles.field}>
              <Ionicons name="lock-closed-outline" size={20} color={colors.accent} />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry
                autoComplete="current-password"
                onSubmitEditing={submit}
                style={styles.input}
              />
            </View>
            {error ? (
              <AppText variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
                {error}
              </AppText>
            ) : null}
            {busy ? (
              <ActivityIndicator color={colors.accent} style={{ height: 54 }} />
            ) : (
              <Button label="Unlock" onPress={submit} disabled={!email || !password} />
            )}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: 24, paddingBottom: 32 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  since: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  form: { gap: 12 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
});
