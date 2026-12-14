// data/radio.js — Radio Browser (radio-browser.info), the same open directory
// the Android app uses. `all.` fans out to the community servers; the other
// hosts are the fallback when one is down.
import { shortStationName, flagOf, countryName } from '../core/format.js';

const SERVERS = ['all.api.radio-browser.info', 'de1.api.radio-browser.info', 'de2.api.radio-browser.info'];
const CACHE_TTL = 10 * 60 * 1000;
const cache = new Map();

const get = async(path, query = {}) => {
  const params = new URLSearchParams({ hidebroken: 'true', ...query });
  const key = `${path}?${params}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value;
  let lastError = null;
  for (const host of SERVERS) {
    try {
      const response = await fetch(`https://${host}${path}?${params}`, {
        headers: { accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      cache.set(key, { at: Date.now(), value: data });
      return data;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error('radio-browser unreachable');
};

const mapStation = (raw) => {
  if (!raw) return null;
  const url = String(raw.url_resolved || raw.url || '');
  if (!url) return null;
  const countryCode = String(raw.countrycode || '').toUpperCase();
  return {
    uuid: raw.stationuuid,
    name: shortStationName(raw.name),
    fullName: raw.name,
    url,
    favicon: raw.favicon || null,
    country: raw.country || null,
    countryCode: countryCode.length === 2 ? countryCode : null,
    state: raw.state || null,
    tags: String(raw.tags || '')
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    codec: raw.codec || null,
    bitrate: raw.bitrate || null,
    clicks: Number(raw.clickcount) || 0,
    lat: Number(raw.geo_lat) || null,
    lon: Number(raw.geo_long) || null,
  };
};

const unique = (stations) => {
  const seen = new Set();
  return stations.filter((station) => station && station.uuid && seen.add(station.uuid));
};

/** Radio Browser returns a crowd for a tag; 80 is what the original keeps. */
const searchPath = async(query, limit = 80, offset = 0) =>
  unique(
    ((await get('/json/stations/search', { order: 'clickcount', reverse: 'true', limit: String(limit), offset: String(offset), ...query })) || [])
      .map(mapStation),
  );

export const radio = {
  /** Every country Radio Browser knows, with its station count. */
  async countries() {
    const data = (await get('/json/countries')) || [];
    return data
      .map((raw) => {
        const code = String(raw.iso_3166_1 || '').toUpperCase();
        if (code.length !== 2) return null;
        return { code, name: countryName(code, raw.name || code), stations: Number(raw.stationcount) || 0 };
      })
      .filter(Boolean)
      .sort((a, b) => b.stations - a.stations);
  },

  /** Most listened stations of a country. */
  top(countryCode = 'CO', offset = 0) {
    return searchPath({ countrycode: countryCode }, 80, offset);
  },

  /** Genre tags, optionally limited to a country. */
  async byTag(tags, countryCode, offset = 0) {
    const list = Array.isArray(tags) ? tags : [tags];
    const groups = await Promise.all(
      list.filter(Boolean).map((tag) => searchPath({ tag, ...(countryCode ? { countrycode: countryCode } : {}) }, 80, offset)),
    );
    if (groups.length === 1) return groups[0];
    const seen = new Set();
    return groups
      .flat()
      .filter((station) => seen.add(station.uuid))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 80);
  },

  search(text, countryCode, offset = 0) {
    return searchPath({ name: text, ...(countryCode ? { countrycode: countryCode } : {}) }, 80, offset);
  },

  /** Random stations for "Sorpréndeme", filtered to codecs a browser plays. */
  async random(count = 30) {
    const data =
      (await get('/json/stations/search', { order: 'random', limit: String(count * 3) })) || [];
    const codecs = new Set(['MP3', 'AAC', 'AAC+', 'OGG']);
    const stations = data
      .filter((raw) => raw.lastcheckok === 1 && codecs.has(String(raw.codec || '').toUpperCase()))
      .map(mapStation);
    return unique(stations).slice(0, count);
  },

  /**
   * The places of the globe: stations that carry coordinates, grouped by
   * country — one point per country, averaged over its stations. States,
   * provinces and cities are not places here: the globe marks countries.
   */
  async places(limit = 400) {
    const data = await get('/json/stations/search', {
      has_geo_info: 'true',
      order: 'clickcount',
      reverse: 'true',
      limit: String(limit),
    });
    const groups = new Map();
    for (const raw of data || []) {
      const station = mapStation(raw);
      if (!station || station.lat == null || station.lon == null) continue;
      const name = countryName(station.countryCode, station.country || '');
      if (!name && !station.countryCode) continue;
      const key = station.countryCode || name.toLowerCase();
      if (!groups.has(key)) groups.set(key, { name, countryCode: station.countryCode, stations: [], lat: 0, lon: 0 });
      groups.get(key).stations.push(station);
    }
    const places = [];
    for (const [key, group] of groups.entries()) {
      const withGeo = group.stations.filter((station) => station.lat && station.lon);
      if (!withGeo.length) continue;
      places.push({
        id: key,
        name: group.name,
        countryCode: group.countryCode,
        stations: group.stations,
        lat: withGeo.reduce((sum, station) => sum + station.lat, 0) / withGeo.length,
        lon: withGeo.reduce((sum, station) => sum + station.lon, 0) / withGeo.length,
      });
    }
    return places.sort((a, b) => b.stations.length - a.stations.length);
  },

  /** The player needs a track, not a station. */
  toTrack(station) {
    const place = station.countryCode
      ? `${flagOf(station.countryCode)} ${countryName(station.countryCode, station.country || '')}`
      : station.country || '';
    return {
      id: `radio:${station.uuid}`,
      title: station.name,
      artist: place,
      duration: null,
      thumbnail: station.favicon,
      source: 'radio',
      url: station.url,
      station,
    };
  },
};

export const radioPlace = (station) =>
  station?.countryCode
    ? `${flagOf(station.countryCode)} ${countryName(station.countryCode, station.country || '')}`
    : station?.country || '';
