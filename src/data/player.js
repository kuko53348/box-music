// data/player.js — one `<audio>` element for the whole app and the queue around
// it. Every screen talks to this object; the mini player and the full screen
// subscribe and repaint their own labels, so playback survives navigation.
import { Audio } from 'flet-box';
import { settings } from '../core/prefs.js';
import { createEmitter } from '../core/emitter.js';
import { artistLabel } from '../core/format.js';
import { streamUrl } from './youtube.js';
import { localFiles } from './local.js';
import { eqUrlFor } from './equalizer.js';

const persisted = settings.get();

let state = {
  queue: [],
  index: -1,
  current: null,
  playing: false,
  loading: false,
  time: 0,
  duration: 0,
  volume: persisted.volume ?? 0.9,
  repeat: persisted.repeat ?? 'off',
  shuffle: Boolean(persisted.shuffle),
  kind: 'songs',
  error: null,
  sleepUntil: 0,
  sleepAtEnd: false,
};

const events = createEmitter();
const emit = (patch = {}) => {
  state = { ...state, ...patch };
  events.emit(state);
};

let audio = null;
let shuffled = [];
let playToken = 0;

/** Exposed so the shell can put the element in the tree (it stays unmounted otherwise). */
export const audioWidget = () => {
  if (audio) return audio;
  audio = Audio({
    src: '',
    controls: false,
    volume: state.volume,
    onTimeUpdate: (current, duration) => {
      const total = Number.isFinite(duration) && duration > 0 ? duration : audio.duration || 0;
      if (!Number.isFinite(total) || total <= 0) return;
      if (state.sleepUntil && Date.now() >= state.sleepUntil) {
        player.pause();
        emit({ sleepUntil: 0, sleepAtEnd: false });
        return;
      }
      if (Math.abs(total - state.duration) > 0.5 || Math.abs(current - state.time) > 0.4) {
        emit({ time: current || 0, duration: total });
      }
    },
    onPlay: () => emit({ playing: true, loading: false, error: null }),
    onPause: () => emit({ playing: false }),
    onEnd: () => player.handleEnded(),
    // Lock-screen controls: the framework widget wires Media Session; the
    // queue stays ours.
    onPreviousTrack: () => player.prev(),
    onNextTrack: () => player.next(),
  });
  audio.hidden = true;
  return audio;
};

/**
 * Where a track's sound comes from. `owned` marks the sources the EQ may
 * pre-render (a file on this device, downloaded or imported): those are
 * same-origin and decodable. Streams and radio are never EQ'd — the shared
 * element must stay untouched by any WebAudio graph (see data/equalizer.js).
 */
const resolveSource = async(track) => {
  if (!track) throw new Error('missing track');
  if (track.source === 'local' || String(track.id).startsWith('local:')) {
    const url = await localFiles.urlFor(track.localUri || track.id);
    if (!url) throw new Error('local-missing');
    return { url, owned: true, cacheKey: `local:${track.id}:${track.localUri || track.id}` };
  }
  if (track.source === 'radio' || String(track.id).startsWith('radio:')) {
    const url = track.url || track.station?.url;
    if (!url) throw new Error('radio-url');
    return { url, owned: false, cacheKey: '' };
  }
  const { downloads } = await import('./downloads.js');
  const saved = await downloads.urlFor(track);
  if (saved) return { url: saved, owned: true, cacheKey: `dl:${track.id}` };
  return { url: await streamUrl(track), owned: false, cacheKey: '' };
};

/**
 * @param {HTMLAudioElement} widget
 * @returns {Promise<void>}
 */
const waitForMetadata = (widget) => new Promise((resolve) => {
  if (widget.readyState >= 1) {
    resolve();
    return;
  }
  const timer = setTimeout(resolve, 1500);
  widget.addEventListener('loadedmetadata', () => {
    clearTimeout(timer);
    resolve();
  }, { once: true });
});

const pref = (patch) => {
  settings.set(patch);
};

export const player = {
  get() {
    return state;
  },

  subscribe: events.subscribe,

  el() {
    return audio;
  },

  /** Replaces the queue and starts at `start`. */
  async playQueue(tracks, start = 0, kind = 'songs') {
    const list = Array.isArray(tracks) ? tracks.filter(Boolean) : [];
    if (!list.length) return;
    const index = Math.max(0, Math.min(start, list.length - 1));
    shuffled = [...list.keys()];
    emit({ queue: list, index, kind, error: null });
    await player.playIndex(index);
  },

  async playTrack(track, kind = 'songs') {
    await player.playQueue([track], 0, kind);
  },

  async playIndex(index) {
    const track = state.queue[index];
    if (!track) return;
    const token = ++playToken;
    emit({ index, current: track, loading: true, error: null, time: 0, duration: track.duration || 0, playing: false });
    const widget = audioWidget();
    try {
      const resolved = await resolveSource(track);
      if (token !== playToken) return;
      // The EQ renders the file itself; the element only ever plays a URL.
      const src = resolved.owned ? await eqUrlFor(resolved.url, resolved.cacheKey) : resolved.url;
      if (token !== playToken) return;
      widget.update({ src });
      // Lock-screen widget metadata for this track (Media Session).
      widget.update({
        mediaTitle: track.title || '',
        mediaArtist: artistLabel(track.artist),
        mediaArtwork: track.thumbnail || '',
      });
      widget.currentTime = 0;
      widget.volume = state.volume;
      await widget.play();
      if (token !== playToken) return;
      emit({ playing: true, loading: false });
      if (track.source !== 'radio') {
        import('./library.js').then(({ library }) => library.recordPlay(track));
      }
    } catch (error) {
      if (token !== playToken) return;
      const reason = error?.name === 'NotAllowedError' ? 'blocked' : String(error?.message || error);
      emit({ loading: false, playing: false, error: reason });
    }
  },

  toggle() {
    if (!audio || !state.current) return;
    if (audio.paused) {
      audio.play().catch ((error) => emit({ error: String(error?.message || error) }));
    } else {
      audio.pause();
    }
  },

  pause() {
    audio?.pause();
  },

  /** Auto-advance at the end of a track. */
  handleEnded() {
    if (state.sleepAtEnd) {
      emit({ sleepAtEnd: false, sleepUntil: 0 });
      return;
    }
    if (state.repeat === 'one') {
      player.seek(0);
      audio?.play().catch (() => {});
      return;
    }
    player.next(true);
  },

  next(auto = false) {
    if (!state.queue.length) return;
    const last = state.queue.length - 1;
    if (state.shuffle && state.queue.length > 1) {
      let pick = state.index;
      for (let i = 0; i < 20 && pick === state.index; i += 1) pick = Math.floor(Math.random() * state.queue.length);
      player.playIndex(pick);
      return;
    }
    if (state.index < last) {
      player.playIndex(state.index + 1);
      return;
    }
    if (!auto || state.repeat === 'all') player.playIndex(0);
    else emit({ playing: false });
  },

  prev() {
    if (!state.queue.length) return;
    if (state.index > 0) player.playIndex(state.index - 1);
    else if (state.repeat === 'all') player.playIndex(state.queue.length - 1);
  },

  /** 0–100 from the progress bar. */
  seekPercent(percent) {
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = (Math.max(0, Math.min(100, Number(percent))) / 100) * audio.duration;
  },

  seek(seconds) {
    if (!audio) return;
    audio.currentTime = Math.max(0, Number(seconds) || 0);
  },

  /**
   * Re-resolves the current track after an EQ change, keeping the position:
   * the pre-rendered file is swapped in and playback continues where it was.
   * Streams and radio are left alone (they are never EQ'd).
   */
  async refreshSource() {
    const track = state.current;
    if (!track || !audio) return;
    const isLocal = track.source === 'local' || String(track.id).startsWith('local:');
    if (!isLocal) {
      const { downloads } = await import('./downloads.js');
      if (!downloads.isDownloaded(track.id)) return;
    }
    const token = ++playToken;
    const wasPlaying = !audio.paused;
    const position = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    emit({ loading: true, error: null });
    try {
      const resolved = await resolveSource(track);
      if (token !== playToken) return;
      const src = resolved.owned ? await eqUrlFor(resolved.url, resolved.cacheKey) : resolved.url;
      if (token !== playToken) return;
      audio.update({ src });
      audio.volume = state.volume;
      if (position > 0) {
        await waitForMetadata(audio);
        if (token !== playToken) return;
        try {
          audio.currentTime = position;
        } catch {
          // Past the end or not seekable yet: the track simply restarts.
        }
      }
      if (wasPlaying) await audio.play();
      if (token !== playToken) return;
      emit({ loading: false, playing: wasPlaying });
    } catch (error) {
      if (token !== playToken) return;
      const reason = error?.name === 'NotAllowedError' ? 'blocked' : String(error?.message || error);
      emit({ loading: false, playing: false, error: reason });
    }
  },

  setVolume(volume) {
    const value = Math.max(0, Math.min(1, Number(volume) || 0));
    if (audio) audio.volume = value;
    pref({ volume: value });
    emit({ volume: value });
  },

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    const repeat = order[(order.indexOf(state.repeat) + 1) % order.length];
    pref({ repeat });
    emit({ repeat });
    return repeat;
  },

  toggleShuffle() {
    pref({ shuffle: !state.shuffle });
    emit({ shuffle: !state.shuffle });
    return state.shuffle;
  },

  addToQueue(track, next = false) {
    if (!track) return;
    const queue = [...state.queue];
    if (next) queue.splice(state.index + 1, 0, track);
    else queue.push(track);
    emit({ queue });
  },

  removeFromQueue(index) {
    if (index < 0 || index >= state.queue.length) return;
    const queue = state.queue.filter((_, i) => i !== index);
    if (!queue.length) {
      player.clear();
      return;
    }
    const playing = index === state.index;
    const nextIndex = index < state.index ? state.index - 1 : Math.min(state.index, queue.length - 1);
    if (playing) {
      emit({ queue });
      player.playIndex(Math.min(index, queue.length - 1));
    } else {
      emit({ queue, index: nextIndex });
    }
  },

  setSleep(minutes) {
    const until = Date.now() + Number(minutes) * 60000;
    emit({ sleepUntil: until, sleepAtEnd: false });
    return until;
  },

  setSleepEnd() {
    emit({ sleepAtEnd: true, sleepUntil: 0 });
  },

  clearSleep() {
    emit({ sleepAtEnd: false, sleepUntil: 0 });
  },

  /** The radio screen already converted stations to tracks. */
  playStation(track, tracks = [track]) {
    // By identity first, then by id: callers map the list to fresh objects,
    // so indexOf() alone always returned -1 and started at the first station.
    const index = Math.max(
      0,
      tracks.findIndex((item) => item === track || (item?.id && item.id === track?.id)),
    );
    return player.playQueue(tracks, index, 'radio');
  },

  clear() {
    if (audio) {
      audio.pause();
      audio.update({ src: null });
    }
    emit({ queue: [], index: -1, current: null, playing: false, time: 0, duration: 0, error: null });
  },
};
