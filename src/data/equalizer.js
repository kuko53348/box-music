// data/equalizer.js — the EQ, pre-rendered offline.
//
// Why not a live WebAudio graph: the player owns ONE <audio> element for the
// whole app (local files, downloads, YouTube streams, radio). Creating a
// MediaElementSource on it would route every later source through the graph,
// and a cross-origin stream without CORS then plays silence forever — there
// is no way to detach a MediaElementSource. So the EQ never touches the live
// element: a local/downloaded file is decoded, run through biquad filters in
// an OfflineAudioContext, encoded back to WAV and played from that blob.
// Streams and radio keep the original URL, untreated, by construction.
//
// Any failure (no WebAudio, undecodable file, fetch blocked) falls back to
// the original URL: the song still plays, just without the EQ.
import { settings } from '../core/prefs.js';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000];
export const EQ_BAND_LABELS = ['60 Hz', '230 Hz', '910 Hz', '3.6 kHz', '14 kHz'];

export const EQ_PRESETS = [
  { id: 'flat', label: 'Plano', bands: [0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Graves', bands: [7, 4, 0, -2, -1] },
  { id: 'treble', label: 'Agudos', bands: [-2, 0, 1, 4, 7] },
  { id: 'vocal', label: 'Vocal', bands: [-3, 2, 5, 3, -2] },
];

const clampBand = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(-12, Math.min(12, Math.round(number)));
};

/** Five sane band gains (dB) from whatever was persisted. */
export const normalizeBands = (bands) => {
  const list = Array.isArray(bands) ? bands : [];
  return EQ_FREQUENCIES.map((_, index) => clampBand(list[index]));
};

/** The EQ as it stands now, or null when it should not touch a playback. */
export const activeEq = () => {
  const current = settings.get();
  if (!current.eqEnabled) return null;
  const bands = normalizeBands(current.eqBands);
  if (bands.every((band) => band === 0)) return null;
  return { bands, signature: bands.join(',') };
};

const CACHE_LIMIT = 6;
const cache = new Map();

const pruneCache = () => {
  while (cache.size > CACHE_LIMIT) {
    const [key, entry] = cache.entries().next().value;
    if (entry.url) URL.revokeObjectURL(entry.url);
    cache.delete (key);
  }
};

/** Renders one decoded buffer through the band chain and peaks it to <= 0.99. */
const renderBuffer = async(buffer, bands) => {
  const offline = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  /** @type {AudioNode} */
  let node = source;
  bands.forEach((gain, index) => {
    const filter = offline.createBiquadFilter();
    filter.type = index === 0 ? 'lowshelf' : index === bands.length - 1 ? 'highshelf' : 'peaking';
    filter.frequency.value = Math.min(EQ_FREQUENCIES[index], buffer.sampleRate * 0.45);
    filter.Q.value = 0.9;
    filter.gain.value = gain;
    node.connect(filter);
    node = filter;
  });
  node.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();

  let peak = 0;
  for (let channel = 0; channel < rendered.numberOfChannels; channel += 1) {
    const data = rendered.getChannelData(channel);
    for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i]));
  }
  if (peak > 0.99) {
    const scale = 0.99 / peak;
    for (let channel = 0; channel < rendered.numberOfChannels; channel += 1) {
      const data = rendered.getChannelData(channel);
      for (let i = 0; i < data.length; i += 1) data[i] *= scale;
    }
  }
  return rendered;
};

/** 16-bit PCM WAV, the one format every <audio> element reads back. */
const encodeWav = (buffer) => {
  const channels = buffer.numberOfChannels;
  const rate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = length * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);
  const writeText = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += bytesPerSample;
    }
  }
  return new Blob([out], { type: 'audio/wav' });
};

const decodeBuffer = async(arrayBuffer) => {
  const context = new AudioContext({ sampleRate: 44100 });
  try {
    return await context.decodeAudioData(arrayBuffer.slice(0));
  } finally {
    context.close().catch (() => {});
  }
};

/**
 * The URL to actually play for a local/downloaded file: the EQ-rendered blob
 * when the EQ is on, the original URL otherwise (or when anything fails).
 * `cacheKey` names the file across blob-URL churn (track id + localUri).
 */
export const eqUrlFor = async(sourceUrl, cacheKey = '') => {
  const eq = activeEq();
  if (!eq || !sourceUrl) return sourceUrl;
  if (typeof OfflineAudioContext === 'undefined' || typeof AudioContext === 'undefined' || typeof fetch !== 'function') {
    return sourceUrl;
  }
  const key = `${cacheKey || sourceUrl}|${eq.signature}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = { url: null, promise: null };
    entry.promise = (async() => {
      const response = await fetch(sourceUrl);
      if (!response.ok) throw new Error(`eq fetch ${response.status}`);
      const decoded = await decodeBuffer(await response.arrayBuffer());
      const rendered = await renderBuffer(decoded, eq.bands);
      const url = URL.createObjectURL(encodeWav(rendered));
      entry.url = url;
      return url;
    })();
    entry.promise.catch (() => cache.delete (key));
    cache.set(key, entry);
    pruneCache();
  }
  try {
    return await entry.promise;
  } catch {
    return sourceUrl;
  }
};
