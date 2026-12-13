// data/mixes.js — the automatic mixes of Inicio, same recipe as the Android
// repository: the daily one changes with the date, then your most played, the
// month's top and one mix per artist you listen to most.
import { t } from '../core/i18n.js';
import { library } from './library.js';

/** Small deterministic RNG so the daily mix is the same all day. */
const seeded = (seed) => {
  let state = seed >>> 0 || 1;
  return () => {
    state^=state << 13;
    state^=state >>> 17;
    state^=state << 5;
    return ((state >>> 0) / 4294967296);
  };
};

const hash = (text) => {
  let value = 0;
  for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) | 0;
  return value;
};

const shuffle = (list, rng) => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const artistList = (artist) =>
  String(artist || '')
    .split(/\s*(?:,|&|\bfeat\.?\b|\bft\.?\b|\by\b)\s*/i)
    .map((name) => name.trim())
    .filter(Boolean);

const normalize = (name) => String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

export const mixMinSongs = 3;

/** Returns the mixes for today, newest data first. */
export const buildMixes = (today = new Date()) => {
  const maxSongs = 50;
  const monthAgo = today.getTime() - 30 * 24 * 60 * 60 * 1000;
  const songs = library.known().filter((track) => !track.label);
  if (songs.length < mixMinSongs) return [];

  const day = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
  const played = (track) => library.plays(track.id);
  const liked = (track) => library.isLiked(track.id);
  const recent = (track) => {
    const entry = library.get().history.find((item) => item.track.id === track.id);
    return entry ? entry.at : 0;
  };

  const mixes = [];
  const rng = seeded(hash(day));

  // Daily: favourites first, then forgotten songs, then the rest.
  const favourites = songs.filter((track) => played(track) > 0 || liked(track));
  const favIds = new Set(favourites.map((track) => track.id));
  const forgotten = songs.filter((track) => !favIds.has(track.id) && recent(track) < monthAgo);
  const rest = songs.filter((track) => !favIds.has(track.id));
  const daily = [...shuffle(favourites, rng).slice(0, 12), ...shuffle(forgotten, rng).slice(0, 8)];
  for (const track of shuffle(rest, rng)) {
    if (daily.length >= 30) break;
    if (!daily.some((item) => item.id === track.id)) daily.push(track);
  }
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const dayNumber = String(today.getDate()).padStart(2, '0');
  mixes.push({
    id: 'daily',
    title: t('mixDailyTitle'),
    subtitle: t('mixDailySubtitle', { day: dayNumber, month }),
    tracks: shuffle(daily, rng).slice(0, maxSongs),
  });

  const top = songs
    .filter((track) => played(track) > 0)
    .sort((a, b) => played(b) - played(a) || recent(b) - recent(a));
  if (top.length >= mixMinSongs) {
    mixes.push({ id: 'top', title: t('mixTopTitle'), subtitle: t('mixTopSubtitle'), tracks: top.slice(0, maxSongs) });
  }

  const monthTop = songs.filter((track) => recent(track) >= monthAgo && played(track) > 0).sort((a, b) => played(b) - played(a));
  if (monthTop.length >= mixMinSongs) {
    mixes.push({
      id: 'month',
      title: t('mixMonthTitle'),
      subtitle: t('mixMonthSubtitle'),
      tracks: monthTop.slice(0, maxSongs),
    });
  }

  const byArtist = new Map();
  for (const track of songs) {
    for (const artist of artistList(track.artist)) {
      const key = normalize(artist);
      if (!key) continue;
      if (!byArtist.has(key)) byArtist.set(key, { name: artist, tracks: [] });
      byArtist.get(key).tracks.push(track);
    }
  }
  const artistRng = seeded(hash(`${day}-artists`));
  const artists = [...byArtist.values()]
    .filter((entry) => entry.tracks.length >= mixMinSongs)
    .sort((a, b) => b.tracks.length - a.tracks.length)
    .slice(0, 4);
  for (const entry of artists) {
    mixes.push({
      id: `artist:${normalize(entry.name)}`,
      title: t('mixArtistTitle', { name: entry.name }),
      subtitle: t('mixArtistSubtitle', { name: entry.name }),
      tracks: shuffle(entry.tracks, artistRng).slice(0, maxSongs),
    });
  }

  const byGenre = new Map();
  for (const track of songs) {
    const genre = track.genre;
    if (!genre || genre === 'Otros') continue;
    if (!byGenre.has(genre)) byGenre.set(genre, []);
    byGenre.get(genre).push(track);
  }
  const genreRng = seeded(hash(`${day}-genres`));
  [...byGenre.entries()]
    .filter(([, tracks]) => tracks.length >= 8)
    .slice(0, 3)
    .forEach(([genre, tracks]) => {
      mixes.push({
        id: `genre-${normalize(genre).replace(/[^a-z0-9]+/g, '-')}`,
        title: t('mixGenreTitle', { genre }),
        subtitle: t('mixGenreSubtitle', { genre }),
        tracks: shuffle(tracks, genreRng).slice(0, maxSongs),
      });
    });

  return mixes;
};

export const mixById = (id) => buildMixes().find((mix) => mix.id === id) || null;
