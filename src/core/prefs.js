// core/prefs.js — the reader's preferences, persisted in localStorage through
// the framework's own Storage helpers. One object, one emitter.
import { getData, saveData } from 'flet-box';
import { createEmitter } from './emitter.js';

const KEY = 'dr.settings.v1';

const DEFAULTS = {
  // 'system' follows the phone's language, like the Android app; a concrete
  // 'es' | 'en' | 'pt' is the reader's own choice.
  lang: 'system',
  name: '',
  onboarded: false,
  background: 'cover',
  autoplay: true,
  engineUrl: 'http://127.0.0.1:8787',
  // Public Invidious instance used when the engine is not reachable. It is a
  // server doing the extraction, so a saturated instance breaks search: this
  // stays configurable instead of baked into the code.
  invidiousUrl: 'https://yt.chocolatemoo53.com',
  volume: 0.9,
  // Equalizer (pre-rendered offline for local/downloaded files only; streams
  // and radio play untreated). Bands are dB at 60/230/910/3.6k/14k Hz.
  eqEnabled: false,
  eqBands: [0, 0, 0, 0, 0],
  eqPreset: 'flat',
  repeat: 'off',
  shuffle: false,
  radioCountry: 'CO',
  lyricsOnline: true,
  // Music only: never load YouTube's video embed; playback then depends on an
  // audio extractor (NewPipe in the APK, the engine or Invidious in the web).
  audioOnly: false,
  prefetch: true,
  autoGenres: true,
  // Icon pack: filled (default) | rounded | rounded-medium | outlined | sharp.
  // Applied as body[data-icons] and read by icons.css.
  iconPack: 'filled',
  barTheme: 'solid',
  appBarTheme: 'solid',
  navTheme: 'glass',
  // Wide-screen sidebar: pinned is the full panel; unpinned is the centered
  // icon rail. railPosition is where that rail anchors.
  sidebarPinned: true,
  railPosition: 'center',
};

export const systemLang = () => {
  const raw = (typeof navigator !== 'undefined' && navigator.language) || 'es';
  const base = raw.slice(0, 2).toLowerCase();
  return ['es', 'en', 'pt'].includes(base) ? base : 'es';
};

const stored = getData(KEY) || {};
let state = { ...DEFAULTS, ...stored };
const events = createEmitter();

const persist = () => {
  saveData(KEY, state);
};

export const settings = {
  get() {
    return state;
  },
  set(patch) {
    state = { ...state, ...patch };
    persist();
    events.emit(state);
    return state;
  },
  subscribe: events.subscribe,
  reset() {
    state = { ...DEFAULTS };
    persist();
    events.emit(state);
    return state;
  },
};

export const lang = () => (state.lang === 'system' ? systemLang() : state.lang);
