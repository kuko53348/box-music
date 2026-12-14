// ui/earthGlobe.js — earthGlobe: a round, offline world map on a <canvas> that turns
// under the finger. Port of the Flutter app's GlobePainter (orthographic
// projection): atmosphere, ocean, graticule, country outlines, one dot per
// country and a brighter one per place that has stations. The outlines come
// from the Android app's assets/world/countries.txt (bundled, no network).
import { Canvas, Container } from 'flet-box';
import { tokens } from '../database/themes.js';
import { worldMapText } from '../data/worldMap.js';
import { countryName } from '../core/format.js';

const DEG = Math.PI / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const MAX_ZOOM = 8;

let parsed = null;
/** Rings with their sines and cosines precomputed, plus one centroid per country. */
const world = () => {
  if (parsed) return parsed;
  const rings = [];
  const centroids = new Map();
  for (const line of worldMapText.split('\n')) {
    if (line.length <= 3) continue;
    const code = line.slice(0, 2);
    const points = line.slice(3).split(' ').filter(Boolean).map((pair) => pair.split(',').map(Number));
    const n = points.length;
    if (!n) continue;
    const ring = { code, n, sinLat: new Float32Array(n), cosLat: new Float32Array(n), sinLon: new Float32Array(n), cosLon: new Float32Array(n) };
    let sumLat = 0;
    let sumLon = 0;
    for (let i = 0; i < n; i += 1) {
      const lon = points[i][0] * DEG;
      const lat = points[i][1] * DEG;
      ring.sinLat[i] = Math.sin(lat);
      ring.cosLat[i] = Math.cos(lat);
      ring.sinLon[i] = Math.sin(lon);
      ring.cosLon[i] = Math.cos(lon);
      sumLat += lat;
      sumLon += lon;
    }
    rings.push(ring);
    // The country's point sits on its largest landmass: averaging every ring
    // would drop it in the sea for archipelagos and multi-part countries.
    const ringCentroid = { lat: sumLat / n, lon: sumLon / n, points: n };
    const current = centroids.get(code);
    if (!current || ringCentroid.points > current.points) centroids.set(code, ringCentroid);
  }
  parsed = {
    rings,
    centroids: [...centroids.entries()].map(([code, entry]) => ({ code, lat: entry.lat, lon: entry.lon })),
  };
  return parsed;
};

/**
 * The round world map, offline and draggable.
 * @param {{ places?: any[], size?: number, onPlace?: (place: any) => void, initial?: { lat: number, lon: number }, initialZoom?: number }} [options]
 */
export const earthGlobe = (options = {}) => {
  const { places = [], onPlace, initial } = options;
  const size = options.size || Math.min(360, (typeof window !== 'undefined' ? window.innerWidth : 360) - 48);
  const radius = size / 2 - 10;

  // Colombia by default, like the radio screen opens on the reader's country.
  const view = { lon: (initial?.lon ?? -74) * DEG, lat: (initial?.lat ?? 4) * DEG };
  // Pinch zoom: how much the sphere is enlarged past the canvas. Past 1 the
  // globe overflows the canvas on purpose — the reader is looking closer, and
  // detail (finer graticule, country names, place labels) fades in with it.
  let zoom = clamp(options.initialZoom ?? 1, 1, MAX_ZOOM);
  let canvasEl = null;
  let ctx = null;
  let dragging = null;
  const pointers = new Map();
  let pinch = null;
  let pinched = false;
  let frame = 0;

  const draw = () => {
    if (!ctx) return;
    const center = size / 2;
    const r = radius * zoom;
    const sinLat0 = Math.sin(view.lat);
    const cosLat0 = Math.cos(view.lat);
    const sinLon0 = Math.sin(view.lon);
    const cosLon0 = Math.cos(view.lon);
    const project = (sinLat, cosLat, sinLon, cosLon) => {
      const cosDl = cosLon * cosLon0 + sinLon * sinLon0;
      const sinDl = sinLon * cosLon0 - cosLon * sinLon0;
      return [cosLat * sinDl, cosLat0 * sinLat - sinLat0 * cosLat * cosDl, sinLat0 * sinLat + cosLat0 * cosLat * cosDl];
    };
    const toX = (x) => center + r * x;
    const toY = (y) => center - r * y;

    ctx.clearRect(0, 0, size, size);

    // Atmosphere: an accent halo just outside the sphere.
    const glow = ctx.createRadialGradient(center, center, r * 0.86, center, center, r * 1.12);
    glow.addColorStop(0, 'rgba(0,0,0,0)');
    glow.addColorStop(0.5, tokens.accentSoft);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(center, center, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Ocean.
    const ocean = ctx.createRadialGradient(center - r * 0.35, center - r * 0.4, r * 0.1, center, center, r * 1.1);
    ocean.addColorStop(0, tokens.surface2);
    ocean.addColorStop(0.55, tokens.background);
    ocean.addColorStop(1, tokens.background);
    ctx.fillStyle = ocean;
    ctx.beginPath();
    ctx.arc(center, center, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, r, 0, Math.PI * 2);
    ctx.clip();

    // Graticule.
    ctx.strokeStyle = tokens.border;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    const line = (points) => {
      let drawing = false;
      for (const [lon, lat] of points) {
        const la = lat * DEG;
        const lo = lon * DEG;
        const [x, y, c] = project(Math.sin(la), Math.cos(la), Math.sin(lo), Math.cos(lo));
        if (c <= 0) {
          drawing = false;
        } else if (!drawing) {
          ctx.moveTo(toX(x), toY(y));
          drawing = true;
        } else {
          ctx.lineTo(toX(x), toY(y));
        }
      }
    };
    // The grid densifies as the reader zooms in: same lines, closer together.
    const step = zoom >= 4.5 ? 5 : zoom >= 2.4 ? 10 : zoom >= 1.55 ? 15 : 30;
    for (let lat = -60; lat <= 60; lat += step) line(Array.from({ length: 91 }, (_, i) => [-180 + i * 4, lat]));
    for (let lon = -180; lon < 180; lon += step) line(Array.from({ length: 41 }, (_, i) => [lon, -80 + i * 4]));
    ctx.stroke();

    // Countries: the fill closes on the sphere's edge, the border only joins
    // visible points.
    const land = new Path2D();
    const borders = new Path2D();
    for (const ring of world().rings) {
      const fill = new Path2D();
      let anyVisible = false;
      let drawing = false;
      for (let i = 0; i < ring.n; i += 1) {
        let [x, y, c] = project(ring.sinLat[i], ring.cosLat[i], ring.sinLon[i], ring.cosLon[i]);
        const visible = c > 0;
        if (!visible) {
          const n = Math.hypot(x, y) || 1;
          x /= n;
          y /= n;
        }
        const px = toX(x);
        const py = toY(y);
        if (i === 0) fill.moveTo(px, py);
        else fill.lineTo(px, py);
        if (visible) {
          anyVisible = true;
          if (drawing) borders.lineTo(px, py);
          else borders.moveTo(px, py);
          drawing = true;
        } else {
          drawing = false;
        }
      }
      if (!anyVisible) continue;
      fill.closePath();
      land.addPath(fill);
    }
    ctx.fillStyle = tokens.surface3;
    ctx.fill(land);
    ctx.strokeStyle = tokens.border;
    ctx.lineWidth = 0.7;
    ctx.stroke(borders);

    // Country points: one dot per country on its largest landmass, growing a
    // little as the reader zooms in so small countries keep theirs.
    ctx.fillStyle = tokens.textFaint;
    const countryDot = 1.1 + Math.min(1.6, Math.max(0, zoom - 1) * 0.3);
    for (const point of world().centroids) {
      const la = point.lat;
      const lo = point.lon;
      const [x, y, c] = project(Math.sin(la), Math.cos(la), Math.sin(lo), Math.cos(lo));
      if (c <= 0.02) continue;
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), countryDot, 0, Math.PI * 2);
      ctx.fill();
    }

    // Country names fade in once the reader is close enough to read them.
    if (zoom > 1.45) {
      const labelFade = clamp((zoom - 1.45) / 0.45, 0, 1);
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const point of world().centroids) {
        const [x, y, c] = project(Math.sin(point.lat), Math.cos(point.lat), Math.sin(point.lon), Math.cos(point.lon));
        if (c <= 0.25) continue;
        const px = toX(x);
        const py = toY(y);
        if (px < -40 || px > size + 40 || py < -14 || py > size + 14) continue;
        ctx.globalAlpha = labelFade * clamp(c, 0, 0.35) / 0.35 * 0.9;
        ctx.strokeStyle = tokens.background;
        ctx.lineWidth = 3;
        ctx.strokeText(countryName(point.code), px, py);
        ctx.fillStyle = tokens.text;
        ctx.fillText(countryName(point.code), px, py);
      }
      ctx.globalAlpha = 1;
    }

    // Station places: a soft halo and a bright core, fading at the edge.
    for (const place of places) {
      const la = Number(place.lat) * DEG;
      const lo = Number(place.lon) * DEG;
      if (!Number.isFinite(la) || !Number.isFinite(lo)) continue;
      const [x, y, c] = project(Math.sin(la), Math.cos(la), Math.sin(lo), Math.cos(lo));
      if (c <= 0.02) continue;
      const fade = clamp(c, 0, 0.35) / 0.35;
      const count = Array.isArray(place.stations) ? place.stations.length : 1;
      const dot = (1.1 + 0.55 * Math.log(count + 1)) * (0.8 + 0.2 * fade);
      ctx.globalAlpha = 0.35 * fade;
      ctx.fillStyle = tokens.accent;
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), dot * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(toX(x), toY(y), dot, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Edge shadow: the sphere's volume.
    const shade = ctx.createRadialGradient(center - r * 0.3, center - r * 0.35, r * 0.2, center, center, r);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.6, 'rgba(0,0,0,0)');
    shade.addColorStop(1, tokens.overlay);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(center, center, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  };

  const placeAt = (px, py) => {
    let best = null;
    let bestDistance = 22;
    const sinLat0 = Math.sin(view.lat);
    const cosLat0 = Math.cos(view.lat);
    const sinLon0 = Math.sin(view.lon);
    const cosLon0 = Math.cos(view.lon);
    for (const place of places) {
      const la = Number(place.lat) * DEG;
      const lo = Number(place.lon) * DEG;
      if (!Number.isFinite(la) || !Number.isFinite(lo)) continue;
      const cosDl = Math.cos(lo) * cosLon0 + Math.sin(lo) * sinLon0;
      const c = sinLat0 * Math.sin(la) + cosLat0 * Math.cos(la) * cosDl;
      if (c <= 0) continue;
      const x = size / 2 + radius * zoom * (Math.cos(la) * (Math.sin(lo) * cosLon0 - Math.cos(lo) * sinLon0));
      const y = size / 2 - radius * zoom * (cosLat0 * Math.sin(la) - sinLat0 * Math.cos(la) * cosDl);
      const distance = Math.hypot(x - px, y - py);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = place;
      }
    }
    return best;
  };

  const onDown = (event) => {
    canvasEl.setPointerCapture?. (event.pointerId);
    canvasEl.style.cursor = 'grabbing';
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom };
      dragging = null;
      pinched = true;
      return;
    }
    if (pointers.size > 2) {
      pinch = null;
      dragging = null;
      return;
    }
    dragging = { x: event.clientX, y: event.clientY, lon: view.lon, lat: view.lat, moved: 0 };
  };
  const onMove = (event) => {
    if (pointers.has(event.pointerId)) {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoom = clamp(pinch.zoom * dist / pinch.dist, 1, MAX_ZOOM);
      schedule();
      return;
    }
    if (!dragging) return;
    const dx = event.clientX - dragging.x;
    const dy = event.clientY - dragging.y;
    dragging.moved = Math.max(dragging.moved, Math.hypot(dx, dy));
    // Sideways is inverted: the map follows the finger the other way round,
    // which is what a sphere under the palm feels like. Closer in, the same
    // finger travel covers less of the world, hence the zoom divisor.
    view.lon = dragging.lon - (dx / (radius * zoom)) * 1.1;
    view.lat = clamp(dragging.lat + (dy / (radius * zoom)) * 1.1, -1.35, 1.35);
    schedule();
  };
  const onUp = (event) => {
    pointers.delete (event.pointerId);
    if (pinch && pointers.size < 2) {
      pinch = null;
      // Rebase the finger that stays down as a fresh drag, so the globe does
      // not jump (or read as a tap) when the pinch ends.
      const rest = [...pointers.values()][0];
      dragging = rest ? { x: rest.x, y: rest.y, lon: view.lon, lat: view.lat, moved: 99 } : null;
      if (!rest) pinched = false;
      return;
    }
    if (!dragging) return;
    const wasTap = dragging.moved < 5 && !pinched;
    dragging = null;
    if (pointers.size === 0) pinched = false;
    if (canvasEl) canvasEl.style.cursor = 'grab';
    if (wasTap && onPlace) {
      const rect = canvasEl.getBoundingClientRect();
      const found = placeAt(event.clientX - rect.left, event.clientY - rect.top);
      if (found) onPlace(found);
    }
  };

  const attach = () => {
    canvasEl.addEventListener('pointerdown', onDown);
    canvasEl.addEventListener('pointermove', onMove);
    canvasEl.addEventListener('pointerup', onUp);
    canvasEl.addEventListener('pointercancel', onUp);
  };

  const canvas = Canvas({
    width: size,
    height: size,
    ref: (el) => {
      canvasEl = el;
      const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.touchAction = 'none';
      el.style.cursor = 'grab';
      el.width = size * dpr;
      el.height = size * dpr;
      ctx = el.getContext('2d');
      ctx.scale(dpr, dpr);
      attach();
      draw();
    },
  });

  canvas.onUnmount(() => {
    if (frame) cancelAnimationFrame(frame);
    if (!canvasEl) return;
    canvasEl.removeEventListener('pointerdown', onDown);
    canvasEl.removeEventListener('pointermove', onMove);
    canvasEl.removeEventListener('pointerup', onUp);
    canvasEl.removeEventListener('pointercancel', onUp);
  });

  return Container({ width: '100%', alignItems: 'center', children: [canvas] });
};

/** Old name, kept so existing imports keep working. @deprecated Use earthGlobe. */
export const globeHeart = earthGlobe;
