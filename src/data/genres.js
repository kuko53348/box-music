// data/genres.js — the genre rules of the Android app: the names Deezer,
// iTunes or file tags bring ("Latin Urban", "Salsa y Tropical", "Rap/Hip Hop")
// are carried to a short list the library browses by. No network here.

/** App genres, in the order they are shown. */
export const appGenres = [
  'Salsa',
  'Reguetón',
  'Vallenato',
  'Bachata',
  'Merengue',
  'Cumbia',
  'Champeta',
  'Popular/Rancheras',
  'Baladas',
  'Pop',
  'Rock',
  'Rock en español',
  'Metal',
  'Electrónica',
  'Hip hop/Rap',
  'Reggae',
  'R&B/Soul',
  'Jazz/Blues',
  'Clásica',
  'Otros',
];

/** Wide genres: when Deezer says this, iTunes is asked for something more precise. */
export const vagueGenres = new Set(['Pop', 'Electrónica', 'Otros']);

const plain = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[áàä]/g, 'a')
    .replace(/[éèë]/g, 'e')
    .replace(/[íìï]/g, 'i')
    .replace(/[óòö]/g, 'o')
    .replace(/[úùü]/g, 'u')
    .replace(/ñ/g, 'n');

/** Rules in order: the first match wins (specific before general). @type {Array<[string, string[]]>} */
const rules = [
  ['Champeta', ['champeta']],
  ['Vallenato', ['vallenat']],
  ['Bachata', ['bachata']],
  ['Merengue', ['merengue']],
  ['Cumbia', ['cumbia']],
  ['Salsa', ['salsa', 'tropical', 'son cubano', 'timba', 'boogaloo', 'guaracha']],
  ['Reguetón', ['reggaeton', 'regueton', 'urbano latino', 'latin urban', 'urbano', 'dembow', 'perreo', 'trap latino']],
  [
    'Popular/Rancheras',
    [
      'ranchera', 'regional mexican', 'mexicana', 'mexicano', 'mariachi', 'corrido', 'norten', 'banda', 'grupero',
      'musica popular', 'popular', 'despecho', 'carrilera', 'guasca',
    ],
  ],
  ['Metal', ['metal']],
  ['Rock en español', ['rock en espanol', 'rock latino', 'latin rock', 'rock y alternativo latino', 'alternativo latino']],
  ['Hip hop/Rap', ['hip hop', 'hip-hop', 'hiphop', 'rap', 'trap', 'drill']],
  ['Electrónica', ['electro', 'electronic', 'electronica', 'dance', 'house', 'techno', 'edm', 'trance', 'dubstep', 'drum', 'deep', 'lofi', 'lo-fi', 'chill', 'ambient', 'club']],
  ['Rock', ['rock', 'alternative', 'alternativ', 'indie', 'punk', 'grunge', 'new wave']],
  ['Reggae', ['reggae', 'dancehall', 'ska']],
  ['R&B/Soul', ['r&b', 'rnb', 'r & b', 'soul', 'funk']],
  ['Jazz/Blues', ['jazz', 'blues', 'swing']],
  ['Clásica', ['classical', 'clasica', 'opera', 'orchestra', 'orquesta sinfonica']],
  ['Baladas', ['balada', 'ballad', 'bolero', 'romantic', 'romantica', 'cantautor', 'singer/songwriter', 'trova']],
  ['Pop', ['pop', 'k-pop']],
  [
    'Otros',
    [
      'soundtrack', 'banda sonora', 'films', 'games', 'kids', 'infantil', 'children', 'folk', 'world', 'country',
      'christian', 'cristian', 'gospel', 'religio', 'african', 'brazil', 'brasil', 'samba', 'bossa', 'tango', 'flamenco',
      'comedy', 'spoken', 'instrumental', 'christmas', 'navidad', 'new age', 'easy listening', 'vocal', 'asian', 'indian',
    ],
  ],
];

/** Names that say nothing about the genre (they come in many tags). */
const junk = /^(\(?\d+\)?|other|others|otro|otros|unknown|desconocido|genre|genero|misc|none|default|music|musica|blank|-|\?)$/;

/** "Latin Music" and the like: not useful alone (salsa, reggaeton and vallenato are all "latin"). */
export const isVagueLatin = (raw) => {
  const s = plain(raw).trim();
  return s.includes('latin') || s === 'latino' || s === 'musica latina' || s === 'world/latin';
};

/** Carries any genre name to one of `appGenres` (null when unrecognized). */
export const canonicalGenre = (raw, options = {}) => {
  if (raw == null) return null;
  const { title } = options;
  const s = plain(raw).trim();
  if (!s || junk.test(s)) return null;
  for (const [genre, keys] of rules) {
    if (keys.some((k) => hasKey(s, k))) {
      if (genre === 'Rock' && title && looksSpanish(title)) return 'Rock en español';
      return genre;
    }
  }
  return null;
};

/** The keyword appears as a word (or word start): "rap" must not fire in "trapo". */
const hasKey = (s, key) => {
  if (/[ /&]|-/.test(key)) return s.includes(key);
  return new RegExp(`(^|[^a-z])${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(s);
};

/** Words that, in a title, album or file name, do say the genre ("Mix Vallenato 2024"). @type {Array<[string, string[]]>} */
const titleRules = [
  ['Champeta', ['champeta']],
  ['Vallenato', ['vallenat']],
  ['Bachata', ['bachata']],
  ['Merengue', ['merengue']],
  ['Cumbia', ['cumbia']],
  ['Salsa', ['salsa', 'son cubano', 'timba', 'boogaloo']],
  ['Reguetón', ['reggaeton', 'regueton', 'perreo', 'dembow']],
  ['Popular/Rancheras', ['ranchera', 'mariachi', 'corrido', 'norteno', 'despecho', 'carrilera']],
  ['Electrónica', ['house mix', 'deep house', 'tech house', 'techno', 'edm', 'lofi', 'lo-fi', 'electronica', 'trance', 'dubstep']],
  ['Baladas', ['bolero', 'baladas']],
];

/** Genre from the title, album or file name. No internet. */
export const genreFromText = (text) => {
  const s = plain(text);
  for (const [genre, keys] of titleRules) {
    if (keys.some((k) => hasKey(s, k))) return genre;
  }
  return null;
};

/** Does the title look Spanish? (separates "Rock en español" from "Rock"). */
export const looksSpanish = (title) => {
  const raw = String(title || '').toLowerCase();
  if (/[áéíóúñ¿¡]/.test(raw)) return true;
  const words = new Set(['de', 'la', 'el', 'los', 'las', 'que', 'mi', 'tu', 'te', 'me', 'amor', 'corazon', 'en', 'y', 'no', 'por', 'para', 'con', 'una', 'un', 'sin', 'yo', 'vida', 'noche', 'quiero', 'eres', 'como', 'cuando', 'donde']);
  const list = plain(title).split(/[^a-z]+/).filter(Boolean);
  return list.filter((w) => words.has(w)).length >= (list.length <= 3 ? 1 : 2);
};

/** "A, B & C feat. D" -> ["A", "B", "C", "D"]. */
export const splitArtists = (artist) =>
  String(artist || '')
    .split(/\s*(?:,|;|\/|\bfeat\.?\b|\bft\.?\b|\bwith\b|\sx\s|\s&\s)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);

/** Lowercase, no accents, no punctuation: the form two names are compared in. */
export const normalizeName = (name) => plain(name).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Same song? The candidate has to contain the asked title, and the artist if both know one. */
export const matches = (title, artist, candidateTitle, candidateArtist) => {
  const a = normalizeName(title);
  const b = normalizeName(candidateTitle);
  if (!a || !b) return false;
  const titleOk = b.includes(a) || a.includes(b);
  if (!titleOk) return false;
  const c = normalizeName(artist);
  const d = normalizeName(candidateArtist);
  if (!c || !d) return true;
  return d.includes(c) || c.includes(d) || splitArtists(candidateArtist).some((name) => normalizeName(name) === c);
};
