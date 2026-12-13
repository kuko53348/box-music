// data/genreFinder.js — puts a genre on the songs of the library without the
// reader doing it by hand. Port of the Android GenreFinder: text rules first,
// then Deezer (the genre of the song's album), then iTunes, then the genre
// most of that artist's songs already share. One song at a time, in the
// background, remembering what it found and what it did not (30 days).
import { getData, saveData } from 'flet-box';
import { settings } from '../core/prefs.js';
import { cleanTitle } from '../core/format.js';
import { library } from './library.js';
import { appGenres, canonicalGenre, genreFromText, isVagueLatin, matches, normalizeName, splitArtists, vagueGenres } from './genres.js';

const KEY = 'dr.genres.v1';
const RETRY_MS = 30 * 24 * 60 * 60 * 1000;

const stored = getData(KEY) || {};
let attempts = stored.attempts && typeof stored.attempts === 'object' ? stored.attempts : {};
const persist = () => saveData(KEY, { attempts });

const enabled = () => settings.get().autoGenres !== false;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// These services are free and keyless: keep their pace (iTunes allows ~20 a minute).
const lastCall = {};
const json = async(url) => {
  const host = new URL(url).host;
  const gap = host === 'itunes.apple.com' ? 3300 : 300;
  const wait = gap - (Date.now() - (lastCall[host] || 0));
  if (wait > 0) await sleep(wait);
  lastCall[host] = Date.now();
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

const albumGenres = new Map();
const deezer = async(title, artist) => {
  const q = artist ? `artist:"${artist}" track:"${title}"` : title;
  const data = await json(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=8`);
  for (const result of data?.data || []) {
    if (!matches(title, artist, result.title || '', result.artist?.name || '')) continue;
    const albumId = result.album?.id;
    if (!albumId) return { genre: null, raw: null };
    let raw;
    if (albumGenres.has(albumId)) {
      raw = albumGenres.get(albumId);
    } else {
      const album = await json(`https://api.deezer.com/album/${albumId}`);
      const names = (album?.genres?.data || []).map((genre) => genre.name);
      raw = names.find((name) => canonicalGenre(name)) ?? names[0] ?? null;
      albumGenres.set(albumId, raw);
    }
    return { genre: canonicalGenre(raw, { title }), raw };
  }
  return { genre: null, raw: null };
};

const itunes = async(title, artist) => {
  const term = [artist, title].filter(Boolean).join(' ');
  const data = await json(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=8&country=CO`);
  for (const result of data?.results || []) {
    if (matches(title, artist, result.trackName || '', result.artistName || '')) {
      return canonicalGenre(result.primaryGenreName, { title });
    }
  }
  return null;
};

const lookup = async(track) => {
  const artist = track.artist ? splitArtists(track.artist)[0] ?? track.artist : null;
  const title = cleanTitle(track.title);
  let dz = { genre: null, raw: null };
  try {
    dz = await deezer(title, artist);
  } catch {
    // Deezer does not send CORS headers on every origin: iTunes still answers.
  }
  if (dz.genre && !vagueGenres.has(dz.genre)) return { genre: dz.genre, source: 'deezer' };
  // Deezer has it but says something general ("Latin Music", "Pop"): iTunes
  // separates Latin music better ("Salsa y Tropical", "Urbano latino").
  const it = await itunes(title, artist);
  if (it && (dz.genre == null || !vagueGenres.has(it))) return { genre: it, source: 'itunes' };
  if (dz.genre) return { genre: dz.genre, source: 'deezer' };
  // Found but with an unrecognized genre: "Otros" beats searching it forever.
  if (dz.raw && !isVagueLatin(dz.raw)) return { genre: 'Otros', source: 'deezer' };
  return { genre: null, source: 'ninguno' };
};

/** The ones that were not found take the genre most of their artist's songs share. */
const byArtist = () => {
  const count = new Map();
  for (const track of library.known()) {
    const genre = library.genreOf(track);
    if (!genre || genre === 'Otros' || !appGenres.includes(genre)) continue;
    for (const name of splitArtists(track.artist)) {
      const key = normalizeName(name);
      if (!key) continue;
      if (!count.has(key)) count.set(key, new Map());
      const map = count.get(key);
      map.set(genre, (map.get(genre) || 0) + 1);
    }
  }
  for (const track of library.known()) {
    if (!library.needsAutoGenre(track)) continue;
    const map = count.get(normalizeName(splitArtists(track.artist)[0] || ''));
    if (!map || !map.size) continue;
    const best = [...map.entries()].reduce((a, b) => (a[1] >= b[1] ? a : b))[0];
    library.setAutoGenre(track.id, best, 'artista');
  }
};

let running = false;
let again = null;

export const runGenreFinder = async() => {
  if (running || !enabled()) return;
  running = true;
  try {
    const todo = library.known().filter((track) => {
      if (String(track.id).startsWith('radio:') || !library.needsAutoGenre(track)) return false;
      const attempt = attempts[track.id];
      return!attempt || Date.now() - attempt > RETRY_MS;
    });
    if (!todo.length) return;
    const online = [];
    for (const track of todo) {
      // Titles and albums that say the genre need no internet.
      const fromText = genreFromText(`${track.title} ${track.album || ''}`);
      if (fromText) {
        attempts[track.id] = Date.now();
        library.setAutoGenre(track.id, fromText, 'titulo');
      } else {
        online.push(track);
      }
    }
    let netErrors = 0;
    for (const track of online) {
      if (!enabled()) break;
      try {
        const { genre, source } = await lookup(track);
        attempts[track.id] = Date.now();
        library.setAutoGenre(track.id, genre, source);
        netErrors = 0;
      } catch {
        // A single cut does not stop the pass; a few in a row mean no internet.
        if (++netErrors >= 3) break;
        await sleep(20000);
      }
    }
    byArtist();
    persist();
  } finally {
    running = false;
  }
};

let started = false;

/** Starts the finder: once at boot and again (debounced) whenever the library changes. */
export const startGenreFinder = () => {
  if (started) return;
  started = true;
  library.subscribe(() => {
    clearTimeout(again);
    again = setTimeout(runGenreFinder, 20000);
  });
  // Turning the switch on runs it now, not on the next library change.
  settings.subscribe(() => {
    if (enabled()) runGenreFinder();
  });
  setTimeout(runGenreFinder, 5000);
};
