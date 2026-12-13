// data/youtube.js — the YouTube side. The app prefers its local engine
// (`scripts/engine.mjs`, yt-dlp) because it searches and resolves exactly like
// the Android app; when the engine is not running it falls back to a public
// Invidious instance, so the port still works from a plain `npm run dev`.
import { settings } from '../core/prefs.js';
import { parseYoutubeTitle, longLabel, formatDuration } from '../core/format.js';
import { ytDlp, newPipe } from './native.js';

const invidiousBase = () => String(settings.get().invidiousUrl || 'https://yt.chocolatemoo53.com').replace(/\/+$/, '');
const ENGINE_TIMEOUT = 9000;
const FALLBACK_TIMEOUT = 12000;

let engineUp = null;
let engineCheckedAt = 0;

const engineBase = () => String(settings.get().engineUrl || '').replace(/\/+$/, '');

const request = async(url, timeout) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

/** Cached for 30 s: a dead engine must not cost every search a timeout. */
export const engineHealth = async(force = false) => {
  if (!force && engineUp !== null && Date.now() - engineCheckedAt < 30000) return engineUp;
  const base = engineBase();
  engineCheckedAt = Date.now();
  if (!base) {
    engineUp = false;
    return false;
  }
  try {
    const data = await request(`${base}/api/health`, 2500);
    engineUp = Boolean(data?.ok);
  } catch {
    engineUp = false;
  }
  return engineUp;
};

const toTrack = (item) => {
  const seconds = Number(item.lengthSeconds || item.duration || 0) || null;
  const parsed = parseYoutubeTitle(item.title || item.name, item.author || item.channel || item.uploader);
  return {
    id: item.videoId || item.id,
    title: parsed.title,
    artist: parsed.artist,
    duration: seconds,
    thumbnail:
      item.thumbnail ||
      item.videoThumbnails?.find((thumb) => /high|medium/.test(thumb.quality))?.url ||
      (item.id ? `https://i.ytimg.com/vi/${item.id}/mqdefault.jpg` : null),
    source: 'youtube',
    label: longLabel(item.title || '', seconds),
  };
};

/** Search returns `{ items, source }` so the screen can say where they came from. */
export const searchYoutube = async(query, limit = 20) => {
  const text = String(query || '').trim();
  if (!text) return { items: [], source: 'none' };

  // The APK has no Node sidecar: its yt-dlp is the native plugin.
  const native = ytDlp();
  if (native) {
    try {
      const result = await native.search({ query: text, limit });
      const data = JSON.parse(result?.json || '{}');
      const items = (data.entries || [])
        .filter((entry) => entry && String(entry.id || '').length === 11)
        .map((entry) =>
          toTrack({
            ...entry,
            // yt-dlp names the channel differently per command.
            author: entry.author || entry.channel || entry.uploader,
            videoThumbnails: entry.thumbnails || [],
          }),
        );
      if (items.length) return { items, source: 'native' };
    } catch {
      // fall through to the public instance
    }
  }

  // The APK's own extractor (NewPipe, Kotlin/Java): no server needed.
  const extractor = newPipe();
  if (extractor) {
    try {
      const result = await extractor.search({ query: text, limit });
      const items = (result?.items || [])
        .filter((item) => item && String(item.id || '').length === 11)
        .map((item) =>
          toTrack({
            ...item,
            videoThumbnails: item.thumbnail ? [{ url: item.thumbnail, quality: 'high' }] : [],
          }),
        );
      if (items.length) return { items, source: 'newpipe' };
    } catch {
      // fall through to the public instance
    }
  }

  if (await engineHealth()) {
    try {
      const data = await request(`${engineBase()}/api/search?q=${encodeURIComponent(text)}&limit=${limit}`, ENGINE_TIMEOUT);
      const items = (data?.items || []).map((item) =>
        toTrack({ ...item, videoThumbnails: item.thumbnail ? [{ url: item.thumbnail, quality: 'high' }] : [] }),
      );
      if (items.length) return { items, source: 'engine' };
    } catch {
      engineUp = false;
    }
  }

  try {
    const data = await request(
      `${invidiousBase()}/api/v1/search?q=${encodeURIComponent(text)}&type=video&region=CO`,
      FALLBACK_TIMEOUT,
    );
    const items = (Array.isArray(data) ? data : []).filter((item) => item.type === 'video' && item.videoId).map(toTrack);
    return { items: items.slice(0, limit), source: 'invidious' };
  } catch {
    return { items: [], source: 'none' };
  }
};

/** A playable URL: engine first, then Invidious' `latest_version` redirect. */
export const streamUrl = async(track) => {
  const id = String(track?.id || '');
  if (!id) throw new Error('missing id');
  const native = ytDlp();
  if (native) {
    try {
      const result = await native.resolve({ id });
      const data = JSON.parse(result?.json || '{}');
      const url = data?.url || (data?.formats || []).find((format) => format?.url)?.url;
      if (url) return url;
    } catch {
      // fall through to the public instance
    }
  }
  // The APK's own extractor (NewPipe, Kotlin/Java): no server needed.
  const extractor = newPipe();
  if (extractor) {
    try {
      const result = await extractor.stream({ id });
      if (result?.url) return result.url;
    } catch {
      // fall through to the public instance
    }
  }
  if (await engineHealth()) {
    try {
      const data = await request(`${engineBase()}/api/stream?id=${encodeURIComponent(id)}`, 20000);
      if (data?.url) return data.url;
    } catch {
      engineUp = false;
    }
  }
  return `${invidiousBase()}/latest_version?id=${encodeURIComponent(id)}&itag=140`;
};

/** Download link for the "Descargar" action (engine only: it streams M4A). */
export const downloadUrl = (track) => (track?.id ? `${engineBase()}/api/download?id=${encodeURIComponent(track.id)}` : null);

/** A track object for one video id, used when a queue only stored ids. */
export const trackFromId = (id, extra = {}) => ({
  id,
  title: extra.title || id,
  artist: extra.artist || '',
  duration: extra.duration || null,
  thumbnail: extra.thumbnail || `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
  source: 'youtube',
  ...extra,
});

export const describeTrack = (track) => `${track.title} · ${formatDuration(track.duration)}`;
