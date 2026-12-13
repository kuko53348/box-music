// data/countries.js — Radio Browser does not say which continent a country is
// on, so the Android app keeps this table; the port uses the same one to group
// "Explorar el mundo" exactly like the original.
import { t } from '../core/i18n.js';
import { countryName, flagOf } from '../core/format.js';

const BY_CONTINENT = {
  southAmerica: 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  centralAmerica:
    'AG AI AW BB BL BQ BS BZ CR CU CW DM DO GD GP GT HN HT JM KN KY LC MF MQ MS NI PA PR SV SX TC TT VC VG VI',
  northAmerica: 'BM CA GL MX PM US',
  europe:
    'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  africa:
    'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  asia:
    'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV VU WF WS',
};

const LABELS = {
  southAmerica: 'worldContinentSouthAmerica',
  centralAmerica: 'worldContinentCentralAmerica',
  northAmerica: 'worldContinentNorthAmerica',
  europe: 'worldContinentEurope',
  africa: 'worldContinentAfrica',
  asia: 'worldContinentAsia',
  oceania: 'worldContinentOceania',
  other: 'worldContinentOther',
};

const continentOfCode = new Map();
for (const [continent, codes] of Object.entries(BY_CONTINENT)) {
  for (const code of codes.split(' ')) continentOfCode.set(code, continent);
}

export const continentOf = (code) => continentOfCode.get(String(code || '').toUpperCase()) || 'other';

export const continentLabel = (continent) => t(LABELS[continent] || LABELS.other);

export const continents = () => Object.keys(BY_CONTINENT).concat('other');

export const countryLabel = (code) => `${flagOf(code)} ${countryName(code, String(code || '').toUpperCase())}`;

export const allCountryCodes = () => [...continentOfCode.keys()].sort();

/** The countries present in a Radio Browser country list, with readable names. */
export const describeCountry = (raw) => {
  const code = String(raw?.iso_3166_1 || raw?.code || '').toUpperCase();
  if (!code || code.length !== 2) return null;
  return {
    code,
    name: countryName(code, raw.name || code),
    stations: Number(raw.stationcount ?? raw.stationCount ?? 0) || 0,
    continent: continentOf(code),
  };
};
