import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DateField } from '@/components/date-field';
import { AppText, Button, Chip, MemoryPhoto, type IconName } from '@/components/ui';
import { colors, fonts, spacing, type Tone } from '@/constants/theme';
import { useMemories } from '@/data/store';
import { pickPhotos, uploadPhoto, type PickedPhoto } from '@/lib/photos';
import { notify } from '@/utils/confirm';
import { isValidISO, toISO, today } from '@/utils/date';

const TONES: Tone[] = ['rose', 'peach', 'lavender', 'sky', 'sage', 'sunset'];
const MAX_PHOTOS = 10;

/** 06 · Add memory */
export default function NewMemoryScreen() {
  const { chapters, addMemory } = useMemories();
  const ongoing = chapters.find((c) => !c.endDate) ?? chapters[chapters.length - 1];

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toISO(today()));
  const [location, setLocation] = useState('');
  const [story, setStory] = useState('');
  const [song, setSong] = useState('');
  const [chapterId, setChapterId] = useState(ongoing?.id ?? '');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [picking, setPicking] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const todayISO = toISO(today());
  const dateOk = isValidISO(date) && date <= todayISO;
  const canSave = title.trim().length > 0 && dateOk && !!chapterId && progress === null;

  const addPhotos = async () => {
    setPicking(true);
    try {
      const picked = await pickPhotos(MAX_PHOTOS - photos.length);
      setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
    } catch (e) {
      notify('Could not open photos', e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  };

  const save = async () => {
    if (!canSave) return;
    try {
      const paths: string[] = [];
      for (let i = 0; i < photos.length; i++) {
        setProgress(`Uploading photo ${i + 1}/${photos.length}…`);
        paths.push(await uploadPhoto(photos[i].uri, chapterId));
      }
      setProgress('Saving…');
      const created = await addMemory({
        chapterId,
        title: title.trim(),
        date,
        location: location.trim(),
        story: story.trim(),
        song: song.trim() || undefined,
        tone: TONES[Math.floor(Math.random() * TONES.length)],
        photos: paths,
      });
      router.back();
      router.push({ pathname: '/memory/[id]', params: { id: created.id } });
    } catch (e) {
      setProgress(null);
      notify('Could not save', e instanceof Error ? e.message : String(e));
    }
  };

  if (chapters.length === 0) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <AppText variant="titleMedium">Create a chapter first</AppText>
        <AppText color={colors.textSecondary} style={{ textAlign: 'center' }}>
          Every memory belongs to a chapter of your story.
        </AppText>
        <Button label="New chapter" onPress={() => router.replace('/new-chapter')} />
        <Pressable onPress={() => router.back()}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={styles.nav}>
        <Pressable onPress={() => router.back()} hitSlop={8} disabled={progress !== null}>
          <AppText color={colors.textSecondary}>Cancel</AppText>
        </Pressable>
        <AppText variant="titleMedium">New memory</AppText>
        <Pressable onPress={save} disabled={!canSave} hitSlop={8}>
          <AppText variant="bodyBold" color={canSave ? colors.accent : colors.border}>
            Save
          </AppText>
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.length < MAX_PHOTOS && (
              <Pressable onPress={addPhotos} disabled={picking} style={styles.addPhoto}>
                <Ionicons name={picking ? 'hourglass-outline' : 'add'} size={26} color={colors.accent} />
                <AppText variant="label" color={colors.accent}>
                  {picking ? 'Preparing…' : 'Add photos'}
                </AppText>
              </Pressable>
            )}
            {photos.map((p, i) => (
              <View key={p.uri}>
                <MemoryPhoto path={p.uri} tone="rose" radius={18} style={styles.photo} />
                <Pressable
                  onPress={() => setPhotos((prev) => prev.filter((_, j) => j !== i))}
                  style={styles.remove}
                  accessibilityLabel="Remove photo">
                  <Ionicons name="close" size={14} color={colors.onAccent} />
                </Pressable>
              </View>
            ))}
          </ScrollView>

          <Field label="Title" icon="create-outline" value={title} onChangeText={setTitle} placeholder="Picnic at Saigon Zoo" />

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Date
            </AppText>
            <DateField value={date} onChange={setDate} max={todayISO} invalid={!dateOk} />
          </View>

          <Field label="Location" icon="location-outline" value={location} onChangeText={setLocation} placeholder="Saigon Zoo, District 1" />

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Chapter
            </AppText>
            <View style={styles.chips}>
              {chapters.map((c) => (
                <Chip key={c.id} label={c.title} active={c.id === chapterId} onPress={() => setChapterId(c.id)} />
              ))}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <AppText variant="caption" color={colors.textSecondary}>
              Story
            </AppText>
            <TextInput
              value={story}
              onChangeText={setStory}
              placeholder="What happened? How did it feel?"
              placeholderTextColor={colors.textSecondary}
              multiline
              textAlignVertical="top"
              style={[styles.box, styles.textarea]}
            />
          </View>

          <Field label="Our song (optional)" icon="musical-notes-outline" value={song} onChangeText={setSong} placeholder="Song – Artist" />

          {progress ? (
            <AppText variant="caption" color={colors.accent} style={{ textAlign: 'center' }}>
              {progress}
            </AppText>
          ) : null}
          <Button label="Save memory" onPress={save} disabled={!canSave} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type FieldProps = ComponentProps<typeof TextInput> & { label: string; icon: IconName };

function Field({ label, icon, ...input }: FieldProps) {
  return (
    <View style={{ gap: 8 }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <View style={[styles.box, styles.fieldRow]}>
        <Ionicons name={icon} size={20} color={colors.accent} />
        <TextInput placeholderTextColor={colors.textSecondary} style={styles.input} {...input} />
      </View>
    </View>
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
  form: { paddingHorizontal: spacing.screen, paddingTop: 8, paddingBottom: 32, gap: 16 },
  addPhoto: {
    width: 100,
    height: 100,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photo: { width: 100, height: 100 },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(61,44,46,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  box: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, height: 52 },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  textarea: { minHeight: 110, padding: 16, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 40, backgroundColor: colors.bg },
});
