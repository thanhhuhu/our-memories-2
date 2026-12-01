// Design tokens — mirrors the "Colors" variables and text styles in the Figma file.

export const colors = {
  bg: '#FFF8F5',
  surface: '#FFFFFF',
  soft: '#FBE9E7',
  primary: '#E8A0A8',
  accent: '#C96B7A',
  text: '#3D2C2E',
  textSecondary: '#8C7B78',
  onAccent: '#FFFFFF',
  border: '#F0DCD8',
} as const;

export type Tone = 'rose' | 'peach' | 'lavender' | 'sky' | 'sage' | 'sunset';

/** Gradient placeholders used until real photos are added. */
export const tones: Record<Tone, readonly [string, string]> = {
  rose: ['#F8C8CD', '#E8A0A8'],
  peach: ['#FFDCC8', '#F2A58E'],
  lavender: ['#E6D9F7', '#B7A3E0'],
  sky: ['#D3E7F8', '#93B8E3'],
  sage: ['#DCEEDF', '#9FCAAD'],
  sunset: ['#FFD0B0', '#C96B7A'],
};

export const fonts = {
  serifBold: 'PlayfairDisplay_700Bold',
  serifSemiBold: 'PlayfairDisplay_600SemiBold',
  regular: 'BeVietnamPro_400Regular',
  medium: 'BeVietnamPro_500Medium',
  semiBold: 'BeVietnamPro_600SemiBold',
} as const;

export const shadow = {
  boxShadow: '0px 8px 24px rgba(201, 107, 122, 0.12)',
} as const;

export const spacing = {
  screen: 24,
  tabBarSpace: 120, // bottom padding so content clears the floating tab bar
} as const;
