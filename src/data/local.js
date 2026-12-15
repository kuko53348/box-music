// data/local.js — audio files the reader brings in with FilePicker. The
// metadata goes to the library, the bytes go to IndexedDB, and playback gets a
// blob URL. A browser that blocks IndexedDB (private mode) still plays the
// files for this session through the in-memory fallback.
import { localId } from '../core/format.js';
import { fileSrc } from './native.js';

const DB_NAME = 'dr-music';
const STORE = 'files';
const memory = new Map();
const urls = new Map();
const contentUrls = new Map();
let dbPromise = null;

const openDb = () => {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return dbPromise;
};

const tx = async(mode, run) => {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const transaction = db.transaction(STORE, mode);
      const store = transaction.objectStore(STORE);
      const request = run(store);
      request.onsuccess = () => resolve(request.result ?? true);
      request.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
};

/** Reads the duration without adding a list entry: metadata only. */
const probeDuration = (file) => {
  if (!file || !file.size) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (value) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = setTimeout(() => done(null), 4000);
    audio.addEventListener('loadedmetadata', () => {
      clearTimeout(timer);
      done(Number.isFinite(audio.duration) ? audio.duration : null);
    });
    audio.addEventListener('error', () => {
      clearTimeout(timer);
      done(null);
    });
    audio.src = url;
  });
};

const titleFromName = (name) => {
  const base = String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').trim();
  const split = base.split(/\s+-\s+/);
  if (split.length >= 2) {
    return { artist: split[0].trim(), title: split.slice(1).join(' - ').trim() };
  }
  return { artist: '', title: base };
};

export const localFiles = {
  /** Imports `File` objects; resolves to library-ready tracks. */
  async addFiles(files) {
    const list = Array.from(files || []);
    const tracks = [];
    for (const file of list) {
      if (!file) continue;
      const id = localId(file.name, file.size, file.lastModified);
      const stored = memory.get(id) || (await tx('readonly', (store) => store.get(id)));
      const blob = stored?.blob || stored;
      if (!blob) await tx('readwrite', (store) => store.put({ blob: file, name: file.name }, id));
      memory.set(id, { blob: file, name: file.name });
      const guessed = titleFromName(file.name);
      const duration = await probeDuration(file);
      // A directory pick carries the folder on the File itself; keep it so
      // the Local page can file the song under its folder like on Android.
      const relative = String(file.webkitRelativePath || '');
      const folder = relative.includes('/') ? relative.slice(0, relative.lastIndexOf('/')) : null;
      tracks.push({
        id,
        title: guessed.title || file.name,
        artist: guessed.artist,
        duration,
        source: 'local',
        size: file.size,
        localUri: id,
        folder,
        thumbnail: null,
        artUri: null,
      });
    }
    return tracks;
  },

  /** A blob URL for the player; cached so a replay does not leak URLs. */
  async urlFor(id) {
    // A MediaStore/SAF URI (the device's own music) has no blob here. It used
    // to play through Capacitor's content server, but that server answers a
    // plain 200 from byte 0 and ignores Range: measured on device, every
    // seek reset the playhead to 0. Materialize the file once as a blob URL
    // (fully seekable) and keep a small rotating cache so switching tracks
    // does not accumulate whole songs in memory.
    if (String(id).startsWith('content://')) {
      if (contentUrls.has(id)) return contentUrls.get(id);
      try {
        const res = await fetch(fileSrc(id));
        if (!res.ok) return fileSrc(id);
        const url = URL.createObjectURL(await res.blob());
        contentUrls.set(id, url);
        while (contentUrls.size > 3) {
          const oldest = contentUrls.keys().next().value;
          if (oldest === id) break;
          URL.revokeObjectURL(contentUrls.get(oldest));
          contentUrls.delete (oldest);
        }
        return url;
      } catch {
        return fileSrc(id);
      }
    }
    if (urls.has(id)) return urls.get(id);
    const entry = memory.get(id) || (await tx('readonly', (store) => store.get(id)));
    const blob = entry?.blob || entry;
    if (!blob) return null;
    if (blob instanceof Blob) memory.set(id, { blob, name: entry?.name || '' });
    const url = URL.createObjectURL(blob);
    urls.set(id, url);
    return url;
  },

  async remove(id) {
    const url = urls.get(id);
    if (url) URL.revokeObjectURL(url);
    urls.delete (id);
    memory.delete (id);
    await tx('readwrite', (store) => store.delete (id));
  },

  async has(id) {
    if (memory.has(id)) return true;
    return Boolean(await tx('readonly', (store) => store.get(id)));
  },

  /** Stores a blob under a caller-chosen id (a download, not an import). */
  async put(id, blob, name = '') {
    memory.set(id, { blob, name });
    await tx('readwrite', (store) => store.put({ blob, name }, id));
    return id;
  },
};
