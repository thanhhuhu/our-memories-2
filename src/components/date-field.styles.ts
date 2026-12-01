import { StyleSheet } from 'react-native';

import { colors, fonts } from '@/constants/theme';

export type DateFieldProps = { value: string; onChange: (iso: string) => void; max?: string; invalid?: boolean };

export const dateFieldStyles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    height: 52,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  input: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: colors.text },
});
