// database/themes.js
// The app's one source of color. Screens import `tokens` from here; the
// framework's own widgets read the same values through the registered palette.
// The values are the Flutter app's `lib/app/theme.dart`, so both apps look the
// same down to the hex. Every hex in this project lives in this file.
import { registerPalette, registerAccent, applyAccentPreference } from 'flet-box';
import { t } from '../core/i18n.js';

/** lib/app/theme.dart · AppColors, plus the surfaces the web build needs. */
export const darkColors = {
  primary: '#22A6F2',
  onPrimary: '#021420',
  primaryBg: 'rgba(34, 166, 242, 0.14)',
  secondary: '#4DBCF8',
  onSecondary: '#021420',
  background: '#08090B',
  surface: '#121418',
  surface2: '#181B21',
  surface3: '#20242C',
  card: '#181B21',
  border: 'rgba(255, 255, 255, 0.07)',
  divider: 'rgba(255, 255, 255, 0.07)',
  hover: 'rgba(255, 255, 255, 0.06)',
  text: '#F3F5F8',
  textDim: '#A3ABB8',
  textFaint: '#6C7480',
  textSecondary: '#A3ABB8',
  textDisabled: '#6C7480',
  overlay: 'rgba(8, 9, 11, 0.78)',
  glass: 'rgba(18, 20, 24, 0.72)',
  glassBorder: 'rgba(255, 255, 255, 0.07)',
  shadow: 'rgba(0, 0, 0, 0.55)',
  focusRing: '#22A6F2',
  like: '#F0457A',
  accent: '#22A6F2',
  accentHover: '#4DBCF8',
  accentSoft: 'rgba(34, 166, 242, 0.14)',
  accentInk: '#021420',
  success: '#10B981',
  warning: '#F5B041',
  warn: '#F5B041',
  danger: '#EF4C4C',
  dangerStrong: '#FCA5A5',
};

export const lightColors = {
  primary: '#1B6FB5',
  onPrimary: '#FFFFFF',
  primaryBg: 'rgba(27, 111, 181, 0.12)',
  secondary: '#4DBCF8',
  onSecondary: '#FFFFFF',
  background: '#F5F7FB',
  surface: '#FFFFFF',
  surface2: '#F1F4F9',
  surface3: '#E6EBF2',
  card: '#FFFFFF',
  border: 'rgba(15, 23, 42, 0.10)',
  divider: 'rgba(15, 23, 42, 0.08)',
  hover: 'rgba(15, 23, 42, 0.05)',
  text: '#0F172A',
  textDim: '#52627A',
  textFaint: '#94A3B8',
  textSecondary: '#52627A',
  textDisabled: '#94A3B8',
  overlay: 'rgba(15, 23, 42, 0.45)',
  glass: 'rgba(255, 255, 255, 0.78)',
  glassBorder: 'rgba(15, 23, 42, 0.10)',
  shadow: 'rgba(15, 23, 42, 0.12)',
  focusRing: '#1B6FB5',
  like: '#DB2777',
  accent: '#1B6FB5',
  accentHover: '#4DBCF8',
  accentSoft: 'rgba(27, 111, 181, 0.12)',
  accentInk: '#FFFFFF',
  success: '#047857',
  warning: '#B45309',
  warn: '#B45309',
  danger: '#DC2626',
  dangerStrong: '#991B1B',
};

/**
 * The tokens a screen actually writes. This app is designed dark; the object is
 * the dark palette plus the few one-off values the design needs (a text on the
 * accent, the scrims and the cover placeholder).
 */
export const tokens = {
  ...darkColors,
  night: '#08090B',
  likeSoft: '#4A2340',
  scrim: 'rgba(8, 9, 11, 0.92)',
  white: '#FFFFFF',
  logoGradient: 'linear-gradient(135deg, #4DBCF8 0%, #1B6FB5)',
  coverGradient: 'linear-gradient(135deg, #1B2027 0%, #121418 100%)',
  scrimSoft: 'rgba(8, 9, 11, 0.55)',
};

/**
 * The six backgrounds of `lib/core/backgrounds.dart`. `cover` has no gradient of
 * its own: it is tinted with the artwork of the song that is playing, so the
 * shell asks `backgroundById` for it and repaints when the track changes.
 */
export const backgrounds = [
  { id: 'cover' },
  {
    id: 'azul',
    gradient:
      'linear-gradient(180deg, rgba(34, 166, 242, 0.28) 0%, rgba(124, 58, 237, 0.08) 45%, #08090B 78%)',
  },
  {
    id: 'aurora',
    gradient:
      'linear-gradient(180deg, rgba(16, 185, 129, 0.33) 0%, rgba(6, 182, 212, 0.13) 45%, #08090B 78%)',
  },
  {
    id: 'atardecer',
    gradient:
      'linear-gradient(180deg, rgba(249, 115, 22, 0.33) 0%, rgba(219, 39, 119, 0.13) 45%, #08090B 78%)',
  },
  {
    id: 'noche',
    gradient:
      'linear-gradient(180deg, rgba(124, 58, 237, 0.33) 0%, rgba(79, 70, 229, 0.13) 45%, #08090B 78%)',
  },
  { id: 'negro', gradient: '#000000' },
];

export const backgroundById = (id) => {
  const entry = backgrounds.find((item) => item.id === id) ?? backgrounds[0];
  return entry.id === 'cover' ? tokens.coverGradient : entry.gradient;
};

export const backgroundLabel = (id) => {
  const labels = {
    cover: 'bgCover',
    azul: 'bgBlue',
    aurora: 'bgAurora',
    atardecer: 'bgSunset',
    noche: 'bgNight',
    negro: 'bgBlack',
  };
  return t(labels[id] || 'bgCover');
};

/** Gradients for the genre tiles on Inicio and the radio filter chips. */
export const genreGradients = {
  salsa: 'linear-gradient(135deg, #6D5DFC 0%, #F0457A 100%)',
  reggaeton: 'linear-gradient(135deg, #1B6FB5 0%, #4DBCF8 100%)',
  vallenato: 'linear-gradient(135deg, #0F766E 0%, #4DBCF8 100%)',
  electronica: 'linear-gradient(135deg, #7C3AED 0%, #22A6F2 100%)',
  popular: 'linear-gradient(135deg, #2B5876 0%, #4E4376 100%)',
  pop: 'linear-gradient(135deg, #0F4C81 0%, #22A6F2 60%, #7DD3FC 100%)',
  rap: 'linear-gradient(135deg, #2B3340 0%, #4A5568 100%)',
  rock: 'linear-gradient(135deg, #5B4CF0 0%, #EC4899 100%)',
  jazz: 'linear-gradient(135deg, #0F766E 0%, #14B8A6 100%)',
  clasica: 'linear-gradient(135deg, #1E3A8A 0%, #60A5FA 100%)',
  lofi: 'linear-gradient(135deg, #0891B2 0%, #67E8F9 100%)',
  kpop: 'linear-gradient(135deg, #BE185D 0%, #F472B6 100%)',
  news: 'linear-gradient(135deg, #334155 0%, #64748B 100%)',
};

export const gradients = {
  hero: 'linear-gradient(135deg, #102A43 0%, #121418 55%, #1A1330 100%)',
  player: 'linear-gradient(180deg, #0B111C 0%, #08090B 55%, #050810 100%)',
  radio: 'linear-gradient(135deg, #0F2A44 0%, #181B21 55%, #241436 100%)',
  card: 'linear-gradient(150deg, #1B2027 0%, #121418 100%)',
  playButton: 'linear-gradient(135deg, #4DBCF8 0%, #22A6F2 100%)',
};

// The reader's accent, the app's brand. Registered before the first screen paints.
registerAccent({ id: 'drblue', label: 'DR Blue', light: '#1B6FB5', dark: '#22A6F2' });
registerPalette('dark', darkColors);
registerPalette('light', lightColors);
applyAccentPreference('drblue');
