// data/lyrics.js — LRCLIB (lrclib.net), the open lyrics database the Android
// app reads. Synced lyrics come as LRC; plain lyrics are the fallback.
const BASE = 'https://lrclib.net/api';
const cache = new Map();

const getJson = async(url) => {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) return null;
  return response.json();
};

/** `[00:12.34] line` → `{ time: 12.34, text: 'line' }`; a line may carry several stamps. */
const parseLrc = (text) => {
  const lines = [];
  for (const raw of String(text || '').split('\n')) {
    const stamps = [...raw.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const body = raw.replace(/\[[^\]]*\]/g, '').trim();
    if (!body) continue;
    for (const stamp of stamps) {
      const minutes = Number(stamp[1]);
      const seconds = Number(stamp[2]);
      const fraction = Number(`0.${(stamp[3] || '0').padEnd(3, '0')}`);
      lines.push({ time: minutes * 60 + seconds + fraction, text: body });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
};

/** A YAML double-quoted scalar is JSON-shaped: reuse the JSON parser. */
const unquote = (value) => {
  const raw = String(value || '').trim();
  if (!raw.startsWith('"')) return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw.replace(/^"|"$/g, '');
  }
};

/**
 * LRCLIB's `lyricsfile`: the same lyrics with per-word millisecond timings.
 *
 *   lines:
 *   - text: "We're no strangers to love "
 *     start_ms: 18834
 *     end_ms: 22088
 *     words:
 *     - text: "We're "
 *       start_ms: 18834
 *       end_ms: 19086
 *
 * Read by indentation (a line entry starts at column 0, a word is indented),
 * because that is the only thing that tells a word's `start_ms` from its
 * line's. Returns null when the entry has no word timing.
 */
const parseWordSync = (yaml) => {
  if (typeof yaml !== 'string' || !yaml.includes('lines:')) return null;
  const lines = [];
  let line = null;
  let word = null;
  for (const raw of yaml.split('\n')) {
    const indent = raw.length - raw.trimStart().length;
    const text = raw.trim();
    if (!text) continue;
    if (/^- text:/.test(raw)) {
      line = { time: 0, text: unquote(text.slice('- text:'.length)), words: [] };
      lines.push(line);
      word = null;
      continue;
    }
    if (/^\s+- text:/.test(raw) && line) {
      word = { text: unquote(text.slice('- text:'.length)), start: 0, end: 0 };
      line.words.push(word);
      continue;
    }
    if (text === 'words:') {
      word = null;
      continue;
    }
    const stamp = /^(start_ms|end_ms):\s*(\d+)/.exec(text);
    if (stamp) {
      // 4+ spaces: a word's field; 2: the line's.
      const target = indent >= 4 ? word : line;
      if (target) target[stamp[1] === 'start_ms' ? 'start' : 'end'] = Number(stamp[2]) / 1000;
    }
  }
  const timed = lines
    .filter((entry) => entry.text.trim() && entry.words.some((item) => item.text.trim() && item.end > item.start))
    .map((entry) => ({
      time: entry.start ?? entry.words[0].start,
      text: entry.text.trim(),
      words: entry.words.filter((item) => item.text.trim()),
    }))
    .sort((a, b) => a.time - b.time);
  return timed.length ? timed : null;
};

const shape = (data) => {
  if (!data) return { status: 'none', lines: [], plain: '' };
  if (data.instrumental) return { status: 'instrumental', lines: [], plain: '' };
  // Word-level timing, when the entry has it, is better than any estimate:
  // the `lyricsfile` is a small YAML the API returns next to the LRC.
  const words = parseWordSync(data.lyricsfile);
  if (words) return { status: 'synced', lines: words, plain: data.plainLyrics || '' };
  const synced = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];
  if (synced.length) return { status: 'synced', lines: synced, plain: data.plainLyrics || '' };
  if (data.plainLyrics) return { status: 'plain', lines: [], plain: data.plainLyrics };
  return { status: 'none', lines: [], plain: '' };
};

/** Channel names that are not the artist: "Rick Astley - Topic", "... VEVO". */
const cleanArtist = (artist) =>
  String(artist || '')
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*VEVO$/i, '')
    .trim();

/**
 * The same song, spelled the ways YouTube gives it to us: the exact pair,
 * the pair without a duration that may not match, the "Artist - Song" title
 * split apart, and a free-text search. The first spelling that answers wins.
 */
const attempts = (track) => {
  const artist = cleanArtist(track.artist);
  const title = String(track.title || '').trim();
  const list = [];
  if (artist) {
    if (track.duration) list.push({ artist_name: artist, track_name: title, duration: String(Math.round(track.duration)) });
    list.push({ artist_name: artist, track_name: title });
  }
  const parts = title.split(/\s+-\s+/);
  if (parts.length >= 2) list.push({ artist_name: parts[0], track_name: parts.slice(1).join(' - ') });
  list.push({ q: title });
  return list;
};

export const lyricsFor = async(track, { refresh = false } = {}) => {
  if (!track || !track.title) return { status: 'none', lines: [], plain: '' };
  const key = `${track.artist || ''}|${track.title}|${track.duration || ''}`;
  if (!refresh && cache.has(key)) return cache.get(key);

  let data = null;
  for (const params of attempts(track)) {
    const query = new URLSearchParams(params);
    try {
      data = await getJson(`${BASE}/get?${query}`);
    } catch {
      data = null;
    }
    if (!data) {
      try {
        const results = await getJson(`${BASE}/search?${query}`);
        const list = Array.isArray(results) ? results : [];
        data = list.find((item) => item.syncedLyrics) || list[0] || null;
      } catch {
        data = null;
      }
    }
    if (data && (data.syncedLyrics || data.plainLyrics || data.instrumental)) break;
    data = null;
  }

  const shaped = shape(data);
  cache.set(key, shaped);
  return shaped;
};

export const lyricsSource = 'LRCLIB';
