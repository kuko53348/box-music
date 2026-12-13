// core/format.js — the small conversions every screen needs: seconds to
// `m:ss`, a greeting that knows the hour, a clean artist label, a flag.
import { t, lang } from './i18n.js';

/** `212` → `3:32`; `3725` → `1:02:05`. */
export const formatDuration = (seconds) => {
  const total = Number(seconds);
  if (!Number.isFinite(total) || total <= 0) return '--:--';
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

/** 5:00–11:59 · 12:00–18:29 · the rest of the day. */
export const greeting = (now = new Date()) => {
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes >= 300 && minutes < 720) return t('fmtGoodMorning');
  if (minutes >= 720 && minutes < 1110) return t('fmtGoodAfternoon');
  return t('fmtGoodEvening');
};

/** The artist a screen shows, never an empty line. */
export const artistLabel = (artist) => (artist && String(artist).trim() ? artist : t('commonUnknownArtist'));

/** Song counts keep the plural shape of the original app. */
export const countText = (count) => t('commonSongCount', { count });

const REGION_NAMES = new Map();

/** `CO` → `🇨🇴 Colombia` (in the reader's language). */
export const flagOf = (code) => {
  if (!code || String(code).length !== 2) return '';
  const upper = String(code).toUpperCase();
  return String.fromCodePoint(...[...upper].map((c) => 127397 + c.charCodeAt(0)));
};

/** ISO code → localized country name, or the code when Intl does not know it. */
export const countryName = (code, fallback = '') => {
  if (!code) return fallback;
  const upper = String(code).toUpperCase();
  if (REGION_NAMES.has(upper)) return REGION_NAMES.get(upper);
  let name = fallback || upper;
  try {
    name = new Intl.DisplayNames([lang()], { type: 'region' }).of (upper) || name;
  } catch {
    /* older browsers: the code is honest enough */
  }
  REGION_NAMES.set(upper, name);
  return name;
};

/** "Salsa - 98.5 FM - Bogotá" → "Salsa": Radio Browser names carry a lot of noise. */
export const shortStationName = (name) => {
  let out = String(name || '').trim();
  for (const separator of [' - ', ' | ', ' – ', ' / ']) {
    const at = out.indexOf(separator);
    if (at >= 4) out = out.slice(0, at);
  }
  if (out.length > 40) {
    const at = out.indexOf(' (');
    if (at >= 4) out = out.slice(0, at);
  }
  return out.trim();
};

// ---- YouTube titles -------------------------------------------------------
// The Android app cleans the noise out of a video title ("(Official Video)",
// "[4K]", hashtags, uploader tags) and guesses which side of the dash is the
// artist. This is the same idea in one pass; a wrong guess only changes a label.

const NOISE =
  /\b(?:official|oficial|video|v[íi]deo|audio|lyrics?|letra|visuali[sz]er|mv|m\/v|hd|hq|4k|8k|1080p|720p|clip|videoclip|en vivo|live session|music video|full album|álbum completo|album completo|remaster(?:ed|izado)?|explicit|subtitulado|espa[ñn]ol|english|color coded)\b/i;

const tidy = (text) =>
  text
    .replace(/[([{]\s*[)\]}]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-–—_.,|]+|[\s\-–—_.,|]+$/g, '')
    .trim();

/** Title case only when the whole line was shouting. */
const fixCaps = (text) => {
  const letters = text.replace(/[^\p{L}]/gu, '');
  if (letters.length < 4 || letters !== letters.toUpperCase()) return text;
  return text
    .toLowerCase()
    .replace(/(^|[\s([\-/&,.¿¡'])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase());
};

export const cleanTitle = (raw) => {
  let text = String(raw || '');
  text = text.split(/\s+[|｜]\s+|\s+\/\/\s+/)[0];
  text = text.replace(/https?:\/\/\S+/g, ' ');
  text = text.replace(/#\S+/g, ' ');
  text = text.replace(/\s*[-–—]?\s*\/[^/\s]+\/\s*$/, '');
  text = text.replace(/[^\p{L}\p{M}\p{N}\s()[\]{}'’&,.!?¿¡:/+\-–—|｜$@*°]/gu, ' ');
  text = text.replace(/\s*[([{][^)\]}]*[)\]}]\s*/g, (match) => (NOISE.test(match) ? ' ' : match));
  text = tidy(text);
  for (let i = 0; i < 3; i += 1) {
    const before = text;
    text = tidy(text.replace(/[\s,]+(?:official|oficial|music|lyrics?|letra|video|v[íi]deo|audio|clip|visualizer|hd|hq|4k|mv)+\s*$/i, ''));
    if (text === before) break;
  }
  return text || String(raw || '').trim();
};

const cleanChannel = (channel) =>
  String(channel || '')
    .replace(/\s*(?:-\s*topic|vevo|tv|official|oficial|music|música|channel|records)\s*$/i, '')
    .replace(/^[\s-]+|[\s-]+$/g, '')
    .trim();

/** `Artist - Song (Official Video)` → `{ artist, title }`, channel as fallback. */
export const parseYoutubeTitle = (raw, channel) => {
  const original = String(raw || '').trim();
  const channelName = cleanChannel(channel);
  const split = cleanTitle(original);
  const dash = split.match(/\s+[-–—]\s*|\s*[-–—]\s+/);
  if (dash) {
    const left = cleanTitle(split.slice(0, dash.index));
    const right = cleanTitle(split.slice(dash.index + dash[0].length));
    if (left && right) {
      const channelIsRight = channelName && channelName.toLowerCase() === right.toLowerCase();
      const channelIsLeft = channelName && channelName.toLowerCase() === left.toLowerCase();
      let artist = left;
      let title = right;
      if (channelIsRight && !channelIsLeft) {
        artist = right;
        title = left;
      }
      return { artist: fixCaps(artist), title: fixCaps(title) };
    }
    const only = left || right;
    if (only) return { artist: fixCaps(channelName || t('commonUnknownArtist')), title: fixCaps(only) };
  }
  return { artist: fixCaps(channelName || t('commonUnknownArtist')), title: fixCaps(split) };
};

/** Long videos are albums or concerts: the tile says so instead of misleading. */
export const longLabel = (rawTitle, seconds) => {
  if (!seconds || Number(seconds) < 15 * 60) return null;
  return /\ben vivo\b|\blive\b|\bconcierto\b|\bconcert\b|\bunplugged\b/i.test(String(rawTitle))
    ? t('trackLabelLive')
    : t('trackLabelFullAlbum');
};

/** Keeps user text safe inside a template that is otherwise plain strings. */
export const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Stable, short id for a local file (name + size + lastModified). */
export const localId = (name, size, modified) => {
  const seed = `${name}:${size}:${modified}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash^=seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `local:${(hash >>> 0).toString(36)}`;
};
