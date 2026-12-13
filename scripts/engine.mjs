#!/usr/bin/env node
/**
 * DR Music · motor local de YouTube
 *
 * Un servidor sin dependencias que envuelve `yt-dlp` para que la app web pueda
 * buscar, resolver el audio y descargar M4A. No es parte del framework: la app
 * funciona sin él (cae a Invidious público), pero con el motor encendido la
 * búsqueda y las descargas son las de la app original.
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

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const YTDLP = process.env.YTDLP || 'yt-dlp';
const CACHE_TTL = 3 * 60 * 60 * 1000;
const MAX_SEARCH = 30;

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

const search = async(query, limit) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), MAX_SEARCH);
  const key = `search:${safeLimit}:${query}`;
  const cached = cacheGet(key);
  if (cached) return cached;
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

const streamUrl = async(id) => {
  const key = `stream:${id}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const out = await runYtDlp(
    ['-f', 'bestaudio[ext=m4a]/bestaudio', '-g', '--no-warnings', `https://www.youtube.com/watch?v=${id}`],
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

const download = (id, res) => {
  res.writeHead(200, {
    'content-type': 'audio/mp4',
    'content-disposition': `attachment; filename="dr-music-${id}.m4a"`,
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  });
  const child = spawn(
    YTDLP,
    ['-f', 'bestaudio[ext=m4a]/bestaudio', '--no-warnings', '-o', '-', `https://www.youtube.com/watch?v=${id}`],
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
      let version = null;
      try {
        version = (await runYtDlp(['--version'], 8000)).trim();
      } catch {
        return json(res, 200, { ok: false, engine: 'yt-dlp', error: 'yt-dlp no está instalado' });
      }
      return json(res, 200, { ok: true, engine: 'yt-dlp', version, download: true, lyrics: true });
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
      return json(res, 200, { url: stream, source: 'yt-dlp' });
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
  console.log(`DR Music engine · http://${HOST}:${PORT}`);
  console.log('Buscando, resolviendo audio y descargando con yt-dlp.');
});
