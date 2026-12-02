import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { AppText, Button } from '@/components/ui';
import { colors, fonts, spacing, tones, type Tone } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { notify } from '@/utils/confirm';
import { errorMessage } from '@/utils/errors';
import { isValidISO, toISO, today } from '@/utils/date';

/** Add a chapter — or edit one with `/new-chapter?id=…` */
export default function ChapterFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { chapters, addChapter, updateChapter } = useMemories();
  const editing = id ? chapters.find((c) => c.id === id) : undefined;

  const [title, setTitle] = useState(editing?.title ?? '');
  const [start, setStart] = useState(editing?.startDate ?? toISO(today()));
  const [ongoing, setOngoing] = useState(editing ? !editing.endDate : true);
  const [end, setEnd] = useState(editing?.endDate ?? toISO(today()));
  const [tone, setTone] = useState<Tone>(editing?.tone ?? 'rose');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [busy, setBusy] = useState(false);

  const startOk = isValidISO(start);
  const endOk = ongoing || (isValidISO(end) && end >= start);
  const canSave = title.trim().length > 0 && startOk && endOk && !busy;

  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    try {
      const input = {
        title: title.trim(),
        startDate: start,
        endDate: ongoing ? undefined : end,
        tone,
        description: description.trim(),
      };
      if (editing) await updateChapter(editing.id, input);
      else await addChapter(input);
      router.back();
    } catch (e) {
      notify('Could not save', errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
        <AppText variant="titleMedium">{editing ? 'Edit chapter' : 'New chapter'}</AppText>
        <Pressable onPress={save} disabled={!canSave} hitSlop={8}>
          <AppText variant="bodyBold" color={canSave ? colors.accent : colors.border}>
            Save
          </AppText>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Label text="Title" />
        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder="Our first year"
          placeholderTextColor={colors.textSecondary}
          style={[styles.box, styles.input]}
        />

        <Label text="Starts" />
        <DateField value={start} onChange={setStart} invalid={!startOk} />

        <View style={styles.switchRow}>
          <AppText variant="bodyBold">Still going</AppText>
          <Switch
            value={ongoing}
            onValueChange={setOngoing}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor={colors.surface}
            {...({ activeThumbColor: colors.surface } as object)} // web-only prop
          />
        </View>
        {!ongoing && (
          <>
            <Label text="Ends" />
            <DateField value={end} onChange={setEnd} invalid={!endOk} />
          </>
        )}

        <Label text="Colour" />
        <View style={styles.tones}>
          {(Object.keys(tones) as Tone[]).map((t) => (
            <Pressable key={t} onPress={() => setTone(t)} accessibilityLabel={t}>
              <LinearGradient
                colors={tones[t]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.swatch, tone === t && styles.swatchActive]}>
                {tone === t && <Ionicons name="checkmark" size={20} color={colors.onAccent} />}
              </LinearGradient>
            </Pressable>
          ))}
        </View>

        <Label text="Description" />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="What was this time like?"
          placeholderTextColor={colors.textSecondary}
          multiline
          textAlignVertical="top"
          style={[styles.box, styles.input, { minHeight: 96, paddingTop: 14 }]}
        />

        <View style={{ height: 8 }} />
        <Button label={busy ? 'Saving…' : editing ? 'Save changes' : 'Save chapter'} onPress={save} disabled={!canSave} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Label({ text }: { text: string }) {
  return (
    <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: -6 }}>
      {text}
    </AppText>
  );
}

const styles = StyleSheet.create({
  nav: {
    height: 52,
    paddingHorizontal: spacing.screen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  form: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: 32, gap: 14 },
  box: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  input: { paddingHorizontal: 16, minHeight: 52, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  tones: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  swatchActive: { borderWidth: 3, borderColor: colors.surface, boxShadow: '0px 0px 0px 2px #C96B7A' },
});
