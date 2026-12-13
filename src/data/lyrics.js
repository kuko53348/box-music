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

const shape = (data) => {
  if (!data) return { status: 'none', lines: [], plain: '' };
  if (data.instrumental) return { status: 'instrumental', lines: [], plain: '' };
  const synced = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];
  if (synced.length) return { status: 'synced', lines: synced, plain: data.plainLyrics || '' };
  if (data.plainLyrics) return { status: 'plain', lines: [], plain: data.plainLyrics };
  return { status: 'none', lines: [], plain: '' };
};

export const lyricsFor = async(track, { refresh = false } = {}) => {
  if (!track || !track.title) return { status: 'none', lines: [], plain: '' };
  const key = `${track.artist || ''}|${track.title}|${track.duration || ''}`;
  if (!refresh && cache.has(key)) return cache.get(key);

  const params = new URLSearchParams({
    artist_name: track.artist || '',
    track_name: track.title,
  });
  if (track.duration) params.set('duration', String(Math.round(track.duration)));

  let data = null;
  try {
    data = await getJson(`${BASE}/get?${params}`);
  } catch {
    data = null;
  }

  if (!data) {
    try {
      const results = await getJson(`${BASE}/search?${params}`);
      data =
        (Array.isArray(results) ? results : []).find((item) => item.syncedLyrics) ||
        (Array.isArray(results) ? results : [])[0] ||
        null;
    } catch {
      data = null;
    }
  }

  const shaped = shape(data);
  cache.set(key, shaped);
  return shaped;
};

export const lyricsSource = 'LRCLIB';
