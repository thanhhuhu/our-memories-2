import Ionicons from '@expo/vector-icons/Ionicons';
import { TextInput, View } from 'react-native';

import { colors } from '@/constants/theme';

import { dateFieldStyles as styles, type DateFieldProps } from './date-field.styles';

/** Native fallback: type the date as YYYY-MM-DD. (Web uses date-field.web.tsx with a real date picker.) */
export function DateField({ value, onChange, invalid }: DateFieldProps) {
  return (
    <View style={[styles.box, invalid && { borderColor: colors.accent }]}>
      <Ionicons name="calendar-outline" size={20} color={colors.accent} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={colors.textSecondary}
        keyboardType="numbers-and-punctuation"
        style={styles.input}
      />
    </View>
  );
}
