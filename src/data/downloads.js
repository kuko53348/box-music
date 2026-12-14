// data/downloads.js — "Descargar" keeps the M4A in this browser's IndexedDB
// (through the same store the imported files use), so the song sounds without
// internet afterwards. The local engine does the fetching; without it there is
// nothing to download and the reader is told why.
import { createEmitter } from '../core/emitter.js';
import { t } from '../core/i18n.js';
import { engineHealth } from './youtube.js';
import { settings } from '../core/prefs.js';
import { localFiles } from './local.js';
import { library, slimTrack } from './library.js';
import { newPipe, ytDlp, fileSrc } from './native.js';

const keyFor = (id) => `dl:${id}`;
const tasks = new Map();
const events = createEmitter();
const messages = createEmitter();

const snapshot = () => ({
  tasks: [...tasks.values()],
  active: [...tasks.values()].filter((task) => task.status === 'queued' || task.status === 'downloading').length,
});

const emit = () => events.emit(snapshot());

const engineBase = () => String(settings.get().engineUrl || '').replace(/\/+$/, '');

/** Reads a fetch response body, reporting how much arrived. */
const readProgress = async(response, onProgress) => {
  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body?.getReader) {
    const blob = await response.blob();
    onProgress(100);
    return blob;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    if (total) onProgress(Math.min(99, Math.round((received / total) * 100)));
  }
  onProgress(100);
  return new Blob(chunks, { type: 'audio/mp4' });
};

export const downloads = {
  get() {
    return snapshot();
  },

  subscribe: events.subscribe,
  onMessage: messages.subscribe,

  /** A downloaded track is a local file for the player. */
  async urlFor(track) {
    if (!track || !library.isDownloaded(track.id)) return null;
    const entry = library.get().downloads.find((item) => item.id === track.id);
    // The APK's yt-dlp writes a real file: the WebView reads it through
    // Capacitor's file server, not from IndexedDB.
    if (entry?.localUri?.startsWith('native:')) return fileSrc(entry.localUri.slice(7));
    return localFiles.urlFor(keyFor(track.id));
  },

  isDownloaded(id) {
    return library.isDownloaded(id);
  },

  task(id) {
    return tasks.get(id) || null;
  },

  /** Queues one track; returns false when it is already known. */
  async start(track) {
    if (!track || !track.id || track.source === 'radio' || track.source === 'local') return false;
    if (library.isDownloaded(track.id) || tasks.has(track.id)) return false;
    tasks.set(track.id, { track: slimTrack(track), status: 'queued', progress: 0, error: null });
    emit();
    downloadOne(track);
    return true;
  },

  cancel(id) {
    const task = tasks.get(id);
    if (!task) return;
    if (task.controller) task.controller.abort();
    tasks.delete (id);
    emit();
  },

  cancelAll() {
    for (const task of [...tasks.values()]) {
      if (task.status === 'queued' || task.status === 'downloading') this.cancel(task.track.id);
    }
  },

  async remove(track) {
    if (!track?.id) return;
    await localFiles.remove(keyFor(track.id));
    library.removeDownload(track.id);
    messages.emit(t('trackDownloadDeleted'));
    emit();
  },

  clearFailed() {
    for (const task of [...tasks.values()]) {
      if (task.status === 'error') tasks.delete (task.track.id);
    }
    emit();
  },
};

const downloadOne = async(track) => {
  const task = tasks.get(track.id);
  if (!task) return;
  const controller = new AbortController();
  task.controller = controller;
  task.status = 'downloading';
  emit();
  try {
    // The APK ships the NewPipe extractor (framework: `flet-box native newpipe`),
    // whose download() resolves { ok, path } like the old YtDlp plugin's did
    // and streams dlProgress events so the button shows real progress.
    const native = ytDlp() || newPipe();
    if (native) {
      let dlListener = null;
      if (typeof native.addListener === 'function') {
        try {
          dlListener = await native.addListener('dlProgress', (event) => {
            if (event?.id === track.id && Number.isFinite(event.progress)) {
              task.progress = event.progress;
              emit();
            }
          });
        } catch {
          dlListener = null;
        }
      }
      let result;
      try {
        result = await native.download({ id: track.id, title: track.title || track.id, artist: track.artist || '' });
      } finally {
        dlListener?.remove?. ()?.catch?. (() => {});
      }
      if (!result?.ok) throw new Error('download');
      library.addDownload({ ...track, localUri: 'native:' + result.path });
      task.status = 'done';
      task.progress = 100;
      emit();
      messages.emit(t('dlDoneMessage', { title: track.title }));
      return;
    }
    const up = await engineHealth();
    if (!up) throw new Error(t('updateOffline'));
    const response = await fetch(`${engineBase()}/api/download?id=${encodeURIComponent(track.id)}`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await readProgress(response, (progress) => {
      task.progress = progress;
      emit();
    });
    if (!blob.size) throw new Error('empty');
    await localFiles.put(keyFor(track.id), blob, `${track.title || track.id}.m4a`);
    library.addDownload(track);
    task.status = 'done';
    task.progress = 100;
    emit();
    messages.emit(t('dlDoneMessage', { title: track.title }));
  } catch (error) {
    task.status = 'error';
    task.error = error?.name === 'AbortError' ? t('commonCancel') : String(error?.message || error);
    emit();
    messages.emit(t('dlFailedMessage', { title: track.title, error: task.error }));
  }
};

/** Saves nothing but metadata: a downloaded song shows in the library at once. */
export const isTrackDownloaded = (track) => Boolean(track?.id) && library.isDownloaded(track.id);
