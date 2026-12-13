// data/recommend.js — "Para ti": songs close to what the reader actually
// listens to. It asks the same YouTube engine the search uses, seeded with the
// artists of the most played tracks, and falls back to the library when the
// engine or the network is not there.
import { t } from '../core/i18n.js';
import { library } from './library.js';
import { searchYoutube } from './youtube.js';

const DAY = 24 * 60 * 60 * 1000;
let cache = null;

const artistNames = (limit = 3) => {
  const counts = new Map();
  for (const track of library.mostPlayed(30)) {
    for (const name of String(track.artist || '').split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b)\s*/i)) {
      const clean = name.trim();
      if (!clean) continue;
      counts.set(clean, (counts.get(clean) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .slice(0, limit);
};

const joinList = (names) => {
  if (names.length <= 1) return names.join('');
  return t('homeListAnd', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] });
};

const knownIds = () => new Set(library.known().map((track) => track.id));

const fromLibrary = (limit = 20) => {
  const played = new Set(library.mostPlayed(40).map((track) => track.id));
  return library
    .known()
    .filter((track) => !played.has(track.id))
    .slice(0, limit);
};

/**
 * The recommendations for today. `force` asks again (the refresh button).
 * Always resolves: an empty list means there is nothing to suggest yet.
 */
export const forYou = async(force = false) => {
  const now = Date.now();
  if (!force && cache && now - cache.at < DAY && cache.tracks.length) return cache;
  const artists = artistNames();
  let tracks = [];
  if (artists.length) {
    const searches = await Promise.allSettled(artists.slice(0, 2).map((name) => searchYoutube(name, 14)));
    const exclude = knownIds();
    const seen = new Set();
    for (const result of searches) {
      if (result.status !== 'fulfilled') continue;
      for (const track of result.value.items) {
        if (!track?.id || exclude.has(track.id) || seen.has(track.id) || track.label) continue;
        seen.add(track.id);
        tracks.push(track);
      }
    }
  }
  if (!tracks.length) tracks = fromLibrary();
  const shuffled = [...tracks].sort(() => Math.random() - 0.5).slice(0, 20);
  cache = {
    at: now,
    tracks: shuffled,
    basedOn: artists,
    label: artists.length ? t('homeForYouBecause', { names: joinList(artists) }) : t('homeForYouTopPlayed'),
  };
  return cache;
};

export const forYouCached = () => cache;

/** Seeds shown as "Porque escuchas …" before the first fetch. */
export const forYouSeeds = () => {
  const artists = artistNames();
  return artists.length ? t('homeForYouBecause', { names: joinList(artists) }) : t('homeForYouTopPlayed');
};
