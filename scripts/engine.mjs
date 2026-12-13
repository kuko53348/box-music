#!/usr/bin/env node
/**
 * Box Music · motor local de YouTube
 *
 * Un servidor en Node que busca, resuelve el audio y descarga M4A para la app
 * web. El extractor principal es @distube/ytdl-core (JavaScript puro, sin
 * binarios); si una operación falla, cae a `yt-dlp` cuando está instalado. No
 * es parte del framework: la app funciona sin él (cae a Invidious público),
 * pero con el motor encendido la búsqueda y las descargas son las de la app
 * original.
 *
 *   node scripts/engine.mjs             # http://127.0.0.1:8787
 *   PORT=9000 node scripts/engine.mjs
 *
 * Endpoints (CORS abierto, solo pensado para localhost):
 *   GET /api/health
 *   GET /api/search?q=...&limit=20
 *   GET /api/stream?id=...
 *   GET /api/playlist?id=...
 *   GET /api/download?id=...
 *   GET /api/lyrics?artist=...&title=...&duration=...
 */
import http from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { Ytdl, Quality, SearchType, chooseFormat } from '@distube/ytdl-core';

const require = createRequire(import.meta.url);
const { version: YTDL_VERSION } = require('@distube/ytdl-core/package.json');

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const YTDLP = process.env.YTDLP || 'yt-dlp';
const CACHE_TTL = 3 * 60 * 60 * 1000;
const MAX_SEARCH = 30;
const ytdl = new Ytdl();

const cache = new Map();
const cacheGet = (key) => {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL) {
    cache.delete (key);
    return null;
  }
  return hit.value;
};
const cacheSet = (key, value) => {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) cache.delete (cache.keys().next().value);
};

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{10,64}$/;
const watchUrl = (id) => `https://www.youtube.com/watch?v=${id}`;

const runYtDlp = async(args, timeout = 30000) => {
  const { stdout } = await execFileAsync(YTDLP, args, {
    maxBuffer: 32 * 1024 * 1024,
    timeout,
  });
  return stdout;
};

const json = (res, status, payload) => {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'cache-control': 'no-store',
  });
  res.end(body);
};

const thumbOf = (entry) => {
  const list = Array.isArray(entry.thumbnails) ? entry.thumbnails : [];
  const best = [...list].sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  return best?.url || (entry.id ? `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg` : '');
};

const mapEntry = (entry) => ({
  id: entry.id,
  title: entry.title || '',
  artist: entry.channel || entry.uploader || '',
  duration: Number(entry.duration) || 0,
  thumbnail: thumbOf(entry),
  source: 'youtube',
});

// A ytdl-core VideoSummary: the channel is `author.name`, the length is
// `lengthSeconds`, and the thumbnails are the same shape yt-dlp uses.
const mapSummary = (entry) => ({
  id: entry.id,
  title: entry.title || '',
  artist: entry.author?.name || '',
  duration: Number(entry.lengthSeconds) || 0,
  thumbnail: thumbOf({ id: entry.id, thumbnails: entry.thumbnails }),
  source: 'youtube',
});

const search = async(query, limit) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), MAX_SEARCH);
  const key = `search:${safeLimit}:${query}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  try {
    const results = await ytdl.search(query, { type: SearchType.Video });
    const items = (Array.isArray(results) ? results : [])
      .filter((entry) => entry && entry.id && VIDEO_ID.test(entry.id))
      .slice(0, safeLimit)
      .map(mapSummary);
    if (items.length) {
      cacheSet(key, items);
      return items;
    }
  } catch (error) {
    console.warn('[engine] ytdl search:', error.message);
  }

  const out = await runYtDlp(
    ['-J', '--flat-playlist', '--no-warnings', `ytsearch${safeLimit}:${query}`],
    45000,
  );
  const data = JSON.parse(out);
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const items = entries
    .filter((entry) => entry && entry.id && VIDEO_ID.test(entry.id))
    .map(mapEntry);
  cacheSet(key, items);
  return items;
};

/** The audio URL from ytdl-core, or from yt-dlp when it cannot. */
const streamUrl = async(id) => {
  const key = `stream:${id}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  try {
    const info = await ytdl.getInfo(watchUrl(id));
    const format = chooseFormat(info.formats, { quality: Quality.HighestAudio });
    if (format?.url) {
      cacheSet(key, format.url);
      return format.url;
    }
  } catch (error) {
    console.warn('[engine] ytdl stream:', error.message);
  }

  const out = await runYtDlp(
    ['-f', 'bestaudio[ext=m4a]/bestaudio', '-g', '--no-warnings', watchUrl(id)],
    45000,
  );
  const url = out.trim().split('\n').filter(Boolean)[0];
  if (!url) throw new Error('yt-dlp no devolvió una URL de audio');
  cacheSet(key, url);
  return url;
};

const playlist = async(id) => {
  const key = `playlist:${id}`;
  const cached = cacheGet(key);
  if (cached) return cached;

  try {
    const data = await ytdl.getPlaylist(id);
    const items = (data.videos || [])
      .filter((entry) => entry && entry.id && VIDEO_ID.test(entry.id))
      .slice(0, 100)
      .map(mapSummary);
    if (items.length) {
      const result = { id, title: data.title || 'Lista', artist: data.author?.name || '', items };
      cacheSet(key, result);
      return result;
    }
  } catch (error) {
    console.warn('[engine] ytdl playlist:', error.message);
  }

  const out = await runYtDlp(
    ['-J', '--flat-playlist', '--no-warnings', `https://www.youtube.com/playlist?list=${id}`],
    60000,
  );
  const data = JSON.parse(out);
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const result = {
    id,
    title: data.title || 'Lista',
    artist: data.channel || data.uploader || '',
    items: entries
      .filter((entry) => entry && entry.id && VIDEO_ID.test(entry.id))
      .slice(0, 100)
      .map(mapEntry),
  };
  cacheSet(key, result);
  return result;
};

const lyrics = async(artist, title, duration) => {
  const key = `lyrics:${artist}:${title}:${duration}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const params = new URLSearchParams({ artist_name: artist, track_name: title });
  if (duration) params.set('duration', String(Math.round(Number(duration))));
  const res = await fetch(`https://lrclib.net/api/get?${params}`, {
    headers: { 'user-agent': 'DRMusicFletBox/1.0' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  cacheSet(key, data);
  return data;
};

const audioHeaders = (res, id) => {
  if (res.headersSent) return;
  res.writeHead(200, {
    'content-type': 'audio/mp4',
    'content-disposition': `attachment; filename="box-music-${id}.m4a"`,
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  });
};

/** Streams ytdl-core's audio, committing the headers on the first chunk. */
const ytdlDownload = async(id, res) => {
  const info = await ytdl.getInfo(watchUrl(id));
  const format = chooseFormat(info.formats, { quality: Quality.HighestAudio });
  if (!format) throw new Error('sin formato de audio');
  const stream = ytdl.download(info, { format });
  await new Promise((resolve, reject) => {
    stream.once('data', (chunk) => {
      audioHeaders(res, id);
      res.write(chunk);
      stream.pipe(res);
      resolve();
    });
    stream.once('error', reject);
  });
  stream.on('error', () => {
    if (!res.writableEnded) res.destroy();
  });
};

const ytDlpDownload = (id, res) => {
  audioHeaders(res, id);
  const child = spawn(
    YTDLP,
    ['-f', 'bestaudio[ext=m4a]/bestaudio', '--no-warnings', '-o', '-', watchUrl(id)],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  child.stdout.pipe(res);
  child.stderr.on('data', () => {});
  child.on('error', () => {
    if (!res.headersSent) json(res, 500, { error: 'No se pudo iniciar yt-dlp' });
    else res.destroy();
  });
  child.on('close', (code) => {
    if (code !== 0 && !res.writableEnded) res.destroy();
  });
};

const download = async(id, res) => {
  try {
    await ytdlDownload(id, res);
  } catch (error) {
    console.warn('[engine] ytdl download:', error.message);
    // Once bytes reached the reader the response cannot switch engines.
    if (res.headersSent) {
      res.destroy();
      return;
    }
    ytDlpDownload(id, res);
  }
};

const server = http.createServer(async(req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
    });
    return res.end();
  }

  try {
    if (url.pathname === '/api/health') {
      let ytDlpVersion = null;
      try {
        ytDlpVersion = (await runYtDlp(['--version'], 8000)).trim();
      } catch {
        ytDlpVersion = null;
      }
      return json(res, 200, {
        ok: true,
        engine: 'ytdl-core',
        version: YTDL_VERSION,
        fallback: ytDlpVersion ? `yt-dlp ${ytDlpVersion}` : null,
        download: true,
        lyrics: true,
      });
    }

    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) return json(res, 400, { error: 'Falta q' });
      const items = await search(q, url.searchParams.get('limit'));
      return json(res, 200, { items });
    }

    if (url.pathname === '/api/stream') {
      const id = url.searchParams.get('id') || '';
      if (!VIDEO_ID.test(id)) return json(res, 400, { error: 'id inválido' });
      const stream = await streamUrl(id);
      return json(res, 200, { url: stream, source: 'ytdl-core' });
    }

    if (url.pathname === '/api/playlist') {
      const id = url.searchParams.get('id') || '';
      if (!PLAYLIST_ID.test(id)) return json(res, 400, { error: 'id inválido' });
      return json(res, 200, await playlist(id));
    }

    if (url.pathname === '/api/download') {
      const id = url.searchParams.get('id') || '';
      if (!VIDEO_ID.test(id)) return json(res, 400, { error: 'id inválido' });
      return download(id, res);
    }

    if (url.pathname === '/api/lyrics') {
      const artist = (url.searchParams.get('artist') || '').trim();
      const title = (url.searchParams.get('title') || '').trim();
      if (!artist || !title) return json(res, 400, { error: 'Faltan artist o title' });
      const data = await lyrics(artist, title, url.searchParams.get('duration'));
      return json(res, data ? 200 : 404, data || { error: 'Sin letra' });
    }

    return json(res, 404, { error: 'Ruta desconocida' });
  } catch (error) {
    console.error('[engine]', error.message);
    return json(res, 500, { error: String(error.message || error) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Box Music engine · http://${HOST}:${PORT}`);
  console.log(`Buscando, resolviendo audio y descargando con @distube/ytdl-core ${YTDL_VERSION}.`);
});
