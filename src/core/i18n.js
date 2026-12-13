// core/i18n.js — the reader's language. Every label the app shows comes from
// here, and the dictionary is generated from the Android app's ARB files, so
// the port says exactly what the original says.
import { locales } from './locales.js';
import { settings, lang as chosenLang } from './prefs.js';

const FALLBACK = 'es';

/** Reads a variable that may also be a function (lazy labels). */
const valueOf = (value) => (typeof value === 'function' ? value() : value);

const readVar = (name, vars) => {
  const raw = vars[name];
  const value = valueOf(raw);
  return value === undefined || value === null ? `{${name}}` : String(value);
};

/**
 * Splits `=0{a} one{b} other{c}` into a map. Braces nest (a plural option can
 * hold another plural or a `{count}`), so the split is depth-aware instead of
 * a regex on `\{[^}]*\}`.
 */
const parseOptions = (text) => {
  const options = {};
  const label = /(=?\d+|zero|one|two|few|many|other)\s*\{/g;
  let match;
  while ((match = label.exec(text))) {
    const open = label.lastIndex - 1;
    let depth = 0;
    let close = open;
    for (; close < text.length; close += 1) {
      if (text[close] === '{') depth += 1;
      else if (text[close] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    options[match[1]] = text.slice(open + 1, close);
    label.lastIndex = close + 1;
  }
  return options;
};

/** ICU-lite: `{name}`, `{n, plural, …}` and `{kind, select, …}`. */
const format = (template, vars = {}) => {
  let out = '';
  let index = 0;
  while (index < template.length) {
    const open = template.indexOf('{', index);
    if (open === -1) {
      out += template.slice(index);
      break;
    }
    out += template.slice(index, open);
    let depth = 0;
    let close = open;
    for (; close < template.length; close += 1) {
      if (template[close] === '{') depth += 1;
      else if (template[close] === '}') {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    const body = template.slice(open + 1, close);
    const firstComma = body.indexOf(',');
    if (firstComma === -1) {
      out += readVar(body.trim(), vars);
    } else {
      const name = body.slice(0, firstComma).trim();
      const rest = body.slice(firstComma + 1).trim();
      const kind = rest.slice(0, rest.indexOf(',')).trim();
      if (kind === 'plural' || kind === 'select') {
        const options = parseOptions(rest.slice(rest.indexOf(',') + 1));
        const raw = valueOf(vars[name]);
        let chosen;
        if (kind === 'plural') {
          const n = Number(raw) || 0;
          chosen = options[`=${n}`] ?? options[n === 1 ? 'one' : 'other'] ?? options.other;
        } else {
          chosen = options[String(raw)] ?? options.other;
        }
        out += format(chosen ?? '', vars);
      } else {
        out += readVar(name, vars);
      }
    }
    index = close + 1;
  }
  return out;
};

/** The language the reader picked, or the one the browser suggests. */
export const lang = () => chosenLang() || FALLBACK;

/** Translates `key`. Unknown keys fall back to Spanish and then to the key. */
export const t = (key, vars) => {
  const dict = locales[lang()] || locales[FALLBACK];
  const template = dict[key] ?? locales[FALLBACK][key] ?? locales.en[key] ?? key;
  return vars ? format(template, vars) : format(template);
};

/** Re-runs `fn` when the language (or any setting) changes. */
export const onLanguage = (fn) => settings.subscribe(() => fn(lang()));

/** The language names shown in Ajustes. */
export const LANGUAGES = [
  { id: 'es', label: 'Español', flag: '🇨🇴' },
  { id: 'en', label: 'English', flag: '🇺🇸' },
  { id: 'pt', label: 'Português', flag: '🇧🇷' },
];
