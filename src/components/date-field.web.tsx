import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { colors, fonts } from '@/constants/theme';

import { dateFieldStyles as styles, type DateFieldProps } from './date-field.styles';

/** Web: the browser's own date picker (works great on Android Chrome and iPhone Safari). */
export function DateField({ value, onChange, max, invalid }: DateFieldProps) {
  return (
    <View style={[styles.box, invalid && { borderColor: colors.accent }]}>
      <Ionicons name="calendar-outline" size={20} color={colors.accent} />
      <input
        type="date"
        value={value}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        style={{
          flex: 1,
          border: 'none',
          background: 'transparent',
          fontFamily: fonts.regular,
          fontSize: 15,
          color: colors.text,
          minWidth: 0,
          height: 44,
        }}
      />
    </View>
  );
}
