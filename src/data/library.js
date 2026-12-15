// data/library.js — what the reader keeps: likes, playlists, history, favorite
// stations, recent searches and the files imported from this device. One
// object, persisted through the framework's storage, with the same shapes the
// Android app uses so a track means the same thing on both.
import { getData, saveData } from 'flet-box';
import { createEmitter } from '../core/emitter.js';
import { countText } from '../core/format.js';

const KEY = 'dr.library.v1';
const HISTORY_LIMIT = 200;

/** Tracks are stored as plain data: only what a tile or the player reads. */
export const slimTrack = (track) => ({
  id: track.id,
  title: track.title,
  artist: track.artist,
  duration: track.duration ?? null,
  thumbnail: track.thumbnail ?? null,
  artUri: track.artUri ?? null,
  source: track.source ?? (String(track.id).startsWith('radio:') ? 'radio' : 'youtube'),
  url: track.url ?? null,
  album: track.album ?? null,
  genre: track.genre ?? null,
  label: track.label ?? null,
  localUri: track.localUri ?? null,
  folder: track.folder ?? null,
});

/**
 * The folder a device file lives in, recovered from a SAF document URI
 * (`content://…/document/primary%3AMusic%2FSalsa%2Fsong.mp3`). Files
 * imported before folders were stored carry only this URI, so the Local
 * page can still file them by folder without a re-import. Returns null for
 * anything that does not encode a path (plain files, MediaStore item URIs,
 * a file at the storage root).
 */
export const folderFromUri = (uri) => {
  if (!uri || typeof uri !== 'string') return null;
  let decoded = uri;
  try {
    decoded = decodeURIComponent(uri);
  } catch {
    decoded = uri;
  }
  const parts = decoded.split('/document/');
  if (parts.length < 2) return null;
  let doc = parts[parts.length - 1];
  const colon = doc.indexOf(':');
  if (colon >= 0) doc = doc.slice(colon + 1);
  if (!doc.includes('/')) return null;
  const folder = doc.slice(0, doc.lastIndexOf('/')).trim();
  return folder || null;
};

const localArtistOf = (track) => {
  const artist = String(track?.artist || '').trim();
  if (artist) return artist;
  const split = String(track?.title || '').split(/\s+-\s+/);
  return split.length > 1 && split[0].trim() ? split[0].trim() : null;
};

const stored = getData(KEY) || {};

let state = {
  likes: Array.isArray(stored.likes) ? stored.likes : [],
  playlists: Array.isArray(stored.playlists) ? stored.playlists : [],
  history: Array.isArray(stored.history) ? stored.history : [],
  stations: Array.isArray(stored.stations) ? stored.stations : [],
  radioRecent: Array.isArray(stored.radioRecent) ? stored.radioRecent : [],
  searches: Array.isArray(stored.searches) ? stored.searches : [],
  locals: Array.isArray(stored.locals) ? stored.locals : [],
  downloads: Array.isArray(stored.downloads) ? stored.downloads : [],
  counts: stored.counts && typeof stored.counts === 'object' ? stored.counts : {},
  // id -> { genre, source, at } from the automatic genre finder (or null when
  // it looked and found nothing, with `at` so it is not retried for 30 days).
  autoGenres: stored.autoGenres && typeof stored.autoGenres === 'object' ? stored.autoGenres : {},
};

const events = createEmitter();
const persist = () => saveData(KEY, state);
const commit = () => {
  persist();
  events.emit(state);
};

const uid = () => `pl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const library = {
  get() {
    return state;
  },

  subscribe: events.subscribe,

  // ---- likes -------------------------------------------------------------
  isLiked(id) {
    return state.likes.some((item) => item.id === id);
  },

  /** Returns the new state (`true` = now liked). */
  toggleLike(track) {
    if (!track || !track.id) return false;
    const exists = state.likes.some((item) => item.id === track.id);
    state = {
      ...state,
      likes: exists ? state.likes.filter((item) => item.id !== track.id) : [slimTrack(track), ...state.likes],
    };
    commit();
    return!exists;
  },

  // ---- history -----------------------------------------------------------
  recordPlay(track) {
    if (!track || !track.id) return;
    const entry = { track: slimTrack(track), at: Date.now() };
    const history = [entry, ...state.history.filter((item) => item.track.id !== track.id)].slice(0, HISTORY_LIMIT);
    const counts = { ...state.counts, [track.id]: (state.counts[track.id] || 0) + 1 };
    state = { ...state, history, counts };
    commit();
  },

  clearHistory() {
    state = { ...state, history: [], counts: {} };
    commit();
  },

  mostPlayed(limit = 12) {
    const byId = new Map();
    for (const entry of state.history) byId.set(entry.track.id, entry.track);
    return [...state.history]
      .sort((a, b) => (state.counts[b.track.id] || 0) - (state.counts[a.track.id] || 0))
      .map((item) => byId.get(item.track.id))
      .filter(Boolean)
      .slice(0, limit);
  },

  // ---- playlists ---------------------------------------------------------
  playlist(id) {
    return state.playlists.find((item) => item.id === id) || null;
  },

  createPlaylist(name, tracks = []) {
    const playlist = {
      id: uid(),
      name: String(name || '').trim() || 'Lista',
      tracks: tracks.map(slimTrack),
      at: Date.now(),
    };
    state = { ...state, playlists: [playlist, ...state.playlists] };
    commit();
    return playlist;
  },

  renamePlaylist(id, name) {
    state = {
      ...state,
      playlists: state.playlists.map((item) => (item.id === id ? { ...item, name: String(name || '').trim() || item.name } : item)),
    };
    commit();
  },

  deletePlaylist(id) {
    state = { ...state, playlists: state.playlists.filter((item) => item.id !== id) };
    commit();
  },

  addToPlaylist(id, tracks) {
    const list = Array.isArray(tracks) ? tracks : [tracks];
    let added = 0;
    state = {
      ...state,
      playlists: state.playlists.map((item) => {
        if (item.id !== id) return item;
        const known = new Set(item.tracks.map((track) => track.id));
        const fresh = list.filter((track) => track && track.id && !known.has(track.id)).map(slimTrack);
        added = fresh.length;
        return { ...item, tracks: [...item.tracks, ...fresh] };
      }),
    };
    commit();
    return added;
  },

  removeFromPlaylist(id, trackId) {
    state = {
      ...state,
      playlists: state.playlists.map((item) =>
        item.id === id ? { ...item, tracks: item.tracks.filter((track) => track.id !== trackId) } : item,
      ),
    };
    commit();
  },

  moveInPlaylist(id, from, to) {
    state = {
      ...state,
      playlists: state.playlists.map((item) => {
        if (item.id !== id) return item;
        const tracks = [...item.tracks];
        if (from < 0 || from >= tracks.length || to < 0 || to >= tracks.length) return item;
        const [moved] = tracks.splice(from, 1);
        tracks.splice(to, 0, moved);
        return { ...item, tracks };
      }),
    };
    commit();
  },

  // ---- local files -------------------------------------------------------
  /** Adds imported files' metadata (the blobs live in data/local.js). */
  addLocal(tracks) {
    const known = new Set(state.locals.map((track) => track.id));
    const fresh = tracks.filter((track) => track && track.id && !known.has(track.id)).map((track) => ({
      ...slimTrack(track),
      source: 'local',
      size: track.size ?? null,
      addedAt: Date.now(),
    }));
    if (!fresh.length) return 0;
    state = { ...state, locals: [...fresh, ...state.locals] };
    commit();
    return fresh.length;
  },

  removeLocal(id) {
    state = { ...state, locals: state.locals.filter((track) => track.id !== id) };
    commit();
  },

  /** The folder a local track lives in: the stored one, else the URI's. */
  localFolder(track) {
    const stored = String(track?.folder || '').trim().replace(/\/+$/, '');
    if (stored) return stored;
    return folderFromUri(track?.localUri) || folderFromUri(track?.id);
  },

  /** The artist a local track is filed under, filename guess included. */
  localArtist(track) {
    return localArtistOf(track);
  },

  /**
   * Local files only, grouped by folder / artist / album / genre. Unlike
   * `groups()` (the whole known library, online included), this never sees
   * a streamed or downloaded track: the Local page is the device's own
   * files, filed separately. Unknown faces keep a null name (the screen
   * labels them "No folder" / "Unknown artist" / …) and sort last.
   */
  localGroups(kind) {
    const lastSegment = (path) => {
      const parts = String(path || '').split('/').filter(Boolean);
      return parts.length ? parts[parts.length - 1] : null;
    };
    const keyOf =
      kind === 'folder'
        ? (track) => library.localFolder(track)
        : kind === 'artist'
          ? (track) => localArtistOf(track)
          : kind === 'album'
            ? (track) => String(track.album || '').trim() || lastSegment(library.localFolder(track))
            : (track) => library.genreOf(track);
    const map = new Map();
    for (const track of state.locals) {
      const name = keyOf(track) || null;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(track);
    }
    return [...map.entries()]
      .map(([name, tracks]) => ({
        name,
        tracks: tracks.sort((a, b) => String(a.title).localeCompare(String(b.title))),
      }))
      .sort((a, b) => {
        if (a.name === null) return 1;
        if (b.name === null) return -1;
        return a.name.localeCompare(b.name);
      });
  },

  // ---- radio favorites ---------------------------------------------------
  isStationFavorite(uuid) {
    return state.stations.some((station) => station.uuid === uuid);
  },

  toggleStation(station) {
    if (!station || !station.uuid) return false;
    const exists = state.stations.some((item) => item.uuid === station.uuid);
    state = {
      ...state,
      stations: exists
        ? state.stations.filter((item) => item.uuid !== station.uuid)
        : [{ ...station, at: Date.now() }, ...state.stations],
    };
    commit();
    return!exists;
  },

  // ---- downloads ---------------------------------------------------------
  isDownloaded(id) {
    return state.downloads.some((track) => track.id === id);
  },

  addDownload(track) {
    if (!track || !track.id || library.isDownloaded(track.id)) return;
    state = { ...state, downloads: [{ ...slimTrack(track), downloadedAt: Date.now() }, ...state.downloads] };
    commit();
  },

  removeDownload(id) {
    state = { ...state, downloads: state.downloads.filter((track) => track.id !== id) };
    commit();
  },

  /** Every song the app knows about, newest first and without repeats. */
  known() {
    const byId = new Map();
    for (const track of state.locals) byId.set(track.id, track);
    for (const track of state.downloads) byId.set(track.id, track);
    for (const track of state.likes) byId.set(track.id, track);
    for (const entry of state.history) byId.set(entry.track.id, entry.track);
    return [...byId.values()];
  },

  /** The last distinct tracks played, newest first. */
  recentlyPlayed(limit = 20) {
    const seen = new Set();
    const list = [];
    for (const entry of state.history) {
      if (seen.has(entry.track.id)) continue;
      seen.add(entry.track.id);
      list.push(entry.track);
      if (list.length >= limit) break;
    }
    return list;
  },

  plays(id) {
    return state.counts[id] || 0;
  },

  /** The genre a track is filed under: the automatic one first, then its own tag. */
  genreOf(track) {
    return state.autoGenres[track?.id]?.genre || track?.genre || null;
  },

  /** Something the automatic genre finder should look at (no genre yet). */
  needsAutoGenre(track) {
    return Boolean(track?.id) && !library.genreOf(track);
  },

  /** Saves what the finder learned; `genre: null` records the miss and its date. */
  setAutoGenre(id, genre, source = 'internet') {
    if (!id) return;
    state = {
      ...state,
      autoGenres: { ...state.autoGenres, [id]: { genre: genre || null, source, at: Date.now() } },
    };
    commit();
  },

  /** Groups the library by one of the three faces a reader browses by. */
  groups(kind) {
    const key = kind === 'artist' ? (track) => track.artist : kind === 'album' ? (track) => track.album : (track) => library.genreOf(track);
    const map = new Map();
    for (const track of library.known()) {
      const name = key(track);
      if (!name) continue;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(track);
    }
    return [...map.entries()]
      .map(([name, tracks]) => ({ name, tracks, coverIds: tracks.map((track) => track.id) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  // ---- radio recents -----------------------------------------------------
  addStationRecent(station) {
    if (!station?.uuid) return;
    state = {
      ...state,
      radioRecent: [{ ...station, at: Date.now() }, ...state.radioRecent.filter((item) => item.uuid !== station.uuid)].slice(0, 12),
    };
    commit();
  },

  // ---- recent searches ---------------------------------------------------
  addSearch(query) {
    const text = String(query || '').trim();
    if (!text) return;
    state = { ...state, searches: [text, ...state.searches.filter((item) => item !== text)].slice(0, 12) };
    commit();
  },

  removeSearch(query) {
    state = { ...state, searches: state.searches.filter((item) => item !== query) };
    commit();
  },

  clearSearches() {
    state = { ...state, searches: [] };
    commit();
  },

  /** Replaces everything with a backup file's payload. */
  restore(data) {
    if (!data || typeof data !== 'object') return false;
    const array = (value) => (Array.isArray(value) ? value : []);
    state = {
      ...state,
      likes: array(data.likes),
      playlists: array(data.playlists),
      history: array(data.history),
      stations: array(data.stations),
      radioRecent: array(data.radioRecent),
      searches: array(data.searches),
      locals: array(data.locals),
      downloads: array(data.downloads),
      counts: data.counts && typeof data.counts === 'object' ? data.counts : {},
      autoGenres: data.autoGenres && typeof data.autoGenres === 'object' ? data.autoGenres : state.autoGenres,
    };
    commit();
    return true;
  },

  // ---- summaries ---------------------------------------------------------
  /** "12 canciones · 3 listas" for the library header. */
  summary() {
    const songs = state.likes.length + state.locals.length;
    return countText(songs);
  },
};

/** The two shapes a screen needs for a "cover" of a list. */
export const playlistCount = (playlist) => countText(playlist?.tracks?.length ?? 0);
