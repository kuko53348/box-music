// screens/radio.js — Radio en vivo: country chart, the two genre rows, search,
// favorites, recent stations and the way into the globe. A station is a
// one-item queue, so zapping never mixes songs and live streams.
import { Container, Row, Column, Text, Icon, Input, BottomSheet, goTo } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { settings } from '../core/prefs.js';
import { flagOf, countryName } from '../core/format.js';
import { library } from '../data/library.js';
import { radio, radioPlace } from '../data/radio.js';
import { player } from '../data/player.js';
import { sectionTitle, coverArt, iconButton, emptyState, hScroll, pill, toast } from '../ui/components.js';

const LATIN = [
  { label: 'Salsa', tags: ['salsa'] },
  { label: 'Vallenato', tags: ['vallenato'] },
  { label: 'radioGenreReggaeton', tags: ['reggaeton'] },
  { label: 'Tropical', tags: ['tropical'] },
  { label: 'Pop', tags: ['pop'] },
  { label: 'radioGenreBallads', tags: ['romantic', 'baladas'] },
  { label: 'Cumbia', tags: ['cumbia'] },
  { label: 'Merengue', tags: ['merengue'] },
  { label: 'Bachata', tags: ['bachata'] },
  { label: 'radioGenrePopular', tags: ['popular'] },
  { label: 'Champeta', tags: ['champeta'] },
  { label: 'radioGenreRancheras', tags: ['ranchera', 'regional mexicana'] },
  { label: 'radioGenreChristian', tags: ['christian', 'cristiana'] },
  { label: 'radioGenreNews', tags: ['news', 'noticias'] },
];

const WORLD = [
  { label: 'Jazz', tags: ['jazz'] },
  { label: 'radioGenreClassical', tags: ['classical'] },
  { label: 'Lo-fi', tags: ['lofi', 'lo-fi'] },
  { label: 'K-pop', tags: ['kpop', 'k-pop'] },
  { label: 'J-pop', tags: ['jpop', 'j-pop', 'anime'] },
  { label: 'Reggae', tags: ['reggae'] },
  { label: 'Rock', tags: ['rock'] },
  { label: 'radioGenreClassicRock', tags: ['classic rock'] },
  { label: 'Metal', tags: ['metal'] },
  { label: 'Blues', tags: ['blues'] },
  { label: 'radioGenreSoulRnb', tags: ['soul', 'rnb'] },
  { label: 'Hip hop', tags: ['hip hop', 'hiphop'] },
  { label: 'radioGenreElectronic', tags: ['electronic'] },
  { label: 'House', tags: ['house'] },
  { label: 'Chill', tags: ['chillout', 'chill'] },
  { label: 'Ambient', tags: ['ambient'] },
  { label: 'Country', tags: ['country'] },
  { label: 'Bossa nova', tags: ['bossa nova'] },
  { label: 'Tango', tags: ['tango'] },
  { label: 'Flamenco', tags: ['flamenco'] },
  { label: 'radioGenre80s', tags: ['80s'] },
  { label: 'radioGenre90s', tags: ['90s'] },
  { label: 'Afrobeats', tags: ['afrobeats', 'afrobeat'] },
  { label: 'Bollywood', tags: ['bollywood'] },
  { label: 'radioGenreWorldNews', tags: ['news'] },
];

const labelOf = (genre) => (genre.label.startsWith('radioGenre') ? t(genre.label) : genre.label);

const heartButton = (station) => {
  const paint = (button) => {
    const favorite = library.isStationFavorite(station.uuid);
    button.update({ children: [Icon({ name: favorite ? 'favorite' : 'favorite_border', size: 20, color: favorite ? tokens.like : tokens.textDim })] });
    button.setAttribute('aria-label', favorite ? t('radioRemoveFavorite') : t('radioAddFavorite'));
  };
  const button = Container({
    width: 40,
    height: 40,
    minWidth: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    onPress: (event) => {
      event?.stopPropagation?. ();
      library.toggleStation(station);
      paint(button);
    },
    children: [Icon({ name: library.isStationFavorite(station.uuid) ? 'favorite' : 'favorite_border', size: 20, color: library.isStationFavorite(station.uuid) ? tokens.like : tokens.textDim })],
  });
  return button;
};

export const playStations = (stations, index) => {
  const station = stations[index];
  if (!station) return;
  library.addStationRecent(station);
  // The index is the one of the row that was pressed: playStation() looked the
  // track up with indexOf() over fresh objects, which never matches, so every
  // row started the queue at station 0 and the player never changed.
  const tracks = stations.map(radio.toTrack);
  player.playQueue(tracks, Math.max(0, Math.min(index, tracks.length - 1)), 'radio');
};

export const stationTile = (station, list, index, options = {}) => {
  const track = radio.toTrack(station);
  const active = options.active;
  return Row({
    width: '100%',
    gap: 12,
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 16,
    paddingRight: 8,
    alignItems: 'center',
    cursor: 'pointer',
    onPress: () => playStations(list, index),
    children: [
      coverArt(track, 48, 8),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: station.name, size: 16, weight: '600', color: active ? tokens.accent : tokens.text, lineClamp: 2 }),
          Text({
            text: [radioPlace(station), station.tags.slice(0, 3).join(' · ')].filter(Boolean).join(' · '),
            size: 14,
            color: tokens.textDim,
            lineClamp: 1,
            overflow: 'hidden',
            whiteSpace: 'nowrap',
          }),
        ],
      }),
      heartButton(station),
    ],
  });
};

/** Small card for the horizontal "Escuchadas hace poco" row. */
const recentCard = (station, list, index) =>
  Column({
    width: 100,
    gap: 4,
    cursor: 'pointer',
    onPress: () => playStations(list, index),
    children: [
      coverArt(radio.toTrack(station), 100, 12),
      Text({ text: station.name, size: 14, weight: '600', color: tokens.text, lineClamp: 2 }),
    ],
  });

/** Opens the country picker; resolves through the callback. */
const countrySheet = (onPick) => {
  let query = '';
  const listHost = Column({ width: '100%', maxHeight: 420, overflowY: 'auto' });
  let countries = [];

  const paint = () => {
    const text = query.toLowerCase();
    const list = countries
      .filter((item) => item.name.toLowerCase().includes(text))
      .slice(0, 60)
      .map((item) =>
        Row({
          width: '100%',
          gap: 12,
          height: 48,
          paddingLeft: 16,
          paddingRight: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            sheet.close();
            onPick(item.code);
          },
          children: [
            Text({ text: flagOf(item.code), size: 18 }),
            Text({ text: item.name, size: 16, color: tokens.text, flex: 1, lineClamp: 1 }),
            Text({ text: String(item.stations), size: 12, color: tokens.textFaint }),
          ],
        }),
      );
    listHost.update({
      children: list.length ? list : [Text({ text: t('worldNoMatch'), size: 14, color: tokens.textDim, padding: 16 })],
    });
  };

  const field = Input({
    placeholder: t('radioSearchCountry'),
    iconLeft: 'search',
    fullWidth: true,
    variant: 'filled',
    borderRadius: 12,
    onChange: (value) => {
      query = value;
      paint();
    },
  });

  const sheet = BottomSheet({
    title: t('radioCountry'),
    content: Column({ width: '100%', gap: 8, children: [field, listHost] }),
    backgroundColor: tokens.surface,
  });
  sheet.open();
  radio.countries().then((data) => {
    countries = data;
    paint();
  }).catch (() => {
    listHost.update({ children: [Text({ text: t('worldCountriesError'), size: 14, color: tokens.textDim, padding: 16 })] });
  });
  paint();
  return sheet;
};

export const RadioScreen = () => {
  let country = settings.get().radioCountry || 'CO';
  let worldwide = false;
  let picked = null;
  let query = '';
  let results = null;
  let loadId = 0;

  const statusHost = Column({ width: '100%', gap: 8 });
  const resultsHost = Column({ width: '100%', gap: 4 });
  const idleHost = Column({ width: '100%', gap: 4 });
  const searchHead = Column({ width: '100%', gap: 8 });
  const chipsHost = Column({ width: '100%', gap: 8 });

  const countryPill = Container({
    height: 40,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 999,
    bgColor: tokens.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('radioCountry'),
    onPress: () => countrySheet((code) => {
      country = code;
      worldwide = false;
      settings.set({ radioCountry: code });
      paintCountry();
      if (results) run(true);
      paintIdle();
      toast(t('worldNowYourCountry', { name: countryName(code) }), 'success');
    }),
    children: [
      Row({
        gap: 8,
        alignItems: 'center',
        children: [
          Text({ text: flagOf(country), size: 16 }),
          Text({ text: countryName(country), size: 14, weight: '600', color: tokens.text, lineClamp: 1 }),
        ],
      }),
    ],
  });

  const paintCountry = () => {
    countryPill.update({
      children: [
        Row({
          gap: 8,
          alignItems: 'center',
          children: [
            Text({ text: flagOf(country), size: 16 }),
            Text({ text: countryName(country), size: 14, weight: '600', color: tokens.text, lineClamp: 1 }),
          ],
        }),
      ],
    });
  };

  const field = Input({
    placeholder: t('radioSearchHint'),
    iconLeft: 'search',
    iconColor: tokens.textDim,
    iconSize: 20,
    clearable: true,
    fullWidth: true,
    variant: 'filled',
    borderRadius: 12,
    onEnter: (value) => {
      query = String(value || '').trim();
      picked = null;
      paintChips();
      run();
    },
    onChange: (value) => {
      if (!value) {
        query = '';
        results = null;
        paintMain();
      }
    },
  });

  const paintChips = () => {
    const row = (genres) =>
      hScroll(
        genres.map((genre) =>
          pill(
            labelOf(genre),
            picked === genre,
            () => {
              picked = picked === genre ? null : genre;
              query = '';
              worldwide = Boolean(picked && WORLD.includes(picked));
              paintChips();
              if (picked) run();
              else {
                results = null;
                paintMain();
              }
            },
            WORLD.includes(genre) && picked !== genre ? 'public' : undefined,
          ),
        ),
        8,
      );
    chipsHost.update({ children: [row(LATIN), row(WORLD)] });
  };

  // Radio Browser pages at 80: a full page means there may be more.
  const loadMore = async() => {
    if (!results || results.length < 80) return;
    const token = loadId;
    const code = worldwide ? null : country;
    try {
      const list = picked
        ? await radio.byTag(picked.tags, code, results.length)
        : await radio.search(query, code, results.length);
      if (token !== loadId) return;
      const seen = new Set(results.map((station) => station.uuid));
      results = [...results, ...list.filter((station) => seen.add(station.uuid))];
      paintResults(results);
    } catch {
      toast(t('radioLoadErrorRetry'), 'warning');
    }
  };

  const paintResults = (stations) => {
    if (!stations.length) {
      resultsHost.update({ children: [emptyState('radio', t('radioNoResults'), t('radioLoadErrorRetry'))] });
      return;
    }
    const rows = stations.map((station, index) => stationTile(station, stations, index));
    if (stations === results && stations.length >= 80) {
      rows.push(
        Row({
          width: '100%',
          gap: 8,
          padding: 16,
          justifyContent: 'center',
          alignItems: 'center',
          cursor: 'pointer',
          onPress: loadMore,
          children: [
            Icon({ name: 'expand_more', size: 18, color: tokens.accent }),
            Text({ text: t('playMore'), size: 14, weight: '600', color: tokens.accent }),
          ],
        }),
      );
    }
    resultsHost.update({ children: rows });
  };

  const paintSearchHead = () => {
    const title = picked ? labelOf(picked) : `"${query}"`;
    searchHead.update({
      children: [
        Row({
          width: '100%',
          gap: 12,
          paddingTop: 12,
          paddingLeft: 16,
          paddingRight: 12,
          alignItems: 'center',
          children: [
            Text({ text: title, size: 18, weight: '700', color: tokens.text, flex: 1, lineClamp: 1 }),
            pill(
              worldwide ? t('radioWorldwide') : t('radioOnlyIn', { country: countryName(country) }),
              worldwide,
              () => {
                worldwide = !worldwide;
                run(true);
              },
              worldwide ? 'public' : 'place',
            ),
          ],
        }),
      ],
    });
  };

  const run = async(keep) => {
    const token = ++loadId;
    paintSearchHead();
    idleHost.update({ children: [] });
    resultsHost.update({
      children: [
        Row({
          width: '100%',
          gap: 12,
          padding: 24,
          justifyContent: 'center',
          children: [
            Icon({ name: 'progress_activity', size: 20, color: tokens.accent }),
            Text({ text: picked ? t('radioPreparingArtist', { name: labelOf(picked) }) : t('searchSearching'), size: 14, color: tokens.textDim }),
          ],
        }),
      ],
    });
    if (keep) results = [];
    try {
      const code = worldwide ? null : country;
      const list = picked ? await radio.byTag(picked.tags, code) : await radio.search(query, code);
      if (token !== loadId) return;
      results = list;
      paintResults(list);
    } catch (error) {
      if (token !== loadId) return;
      results = [];
      resultsHost.update({
        children: [emptyState('cloud_off', t('radioLoadError'), String(error?.message || error))],
      });
    }
  };

  const globeBanner = Row({
    width: '100%',
    gap: 12,
    padding: 16,
    borderRadius: 12,
    gradient: tokens.logoGradient,
    alignItems: 'center',
    cursor: 'pointer',
    onPress: () => goTo('/radio/globo'),
    children: [
      Icon({ name: 'public', size: 32, color: tokens.white }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: t('worldTitle'), size: 16, weight: '700', color: tokens.white }),
          Text({ text: t('globeBannerEmpty'), size: 12, color: tokens.white, lineClamp: 2 }),
        ],
      }),
      Icon({ name: 'chevron_right', size: 20, color: tokens.white }),
    ],
  });

  const bigButton = (icon, title, subtitle, onPress) =>
    Row({
      flex: 1,
      gap: 8,
      padding: 12,
      borderRadius: 12,
      bgColor: tokens.surface2,
      alignItems: 'center',
      cursor: 'pointer',
      onPress,
      children: [
        Container({
          width: 32,
          height: 32,
          borderRadius: 999,
          bgColor: tokens.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
          children: [Icon({ name: icon, size: 18, color: tokens.accent })],
        }),
        Column({
          flex: 1,
          gap: 4,
          children: [
            Text({ text: title, size: 14, weight: '700', color: tokens.text, lineClamp: 2 }),
            Text({ text: subtitle, size: 12, color: tokens.textDim, lineClamp: 2 }),
          ],
        }),
      ],
    });

  const paintIdle = () => {
    const favourites = library.get().stations;
    const recent = library.get().radioRecent;
    const topHost = Column({ width: '100%', gap: 4 });
    idleHost.update({
      children: [
        Container({ width: '100%', paddingLeft: 16, paddingRight: 16, paddingTop: 8, children: [globeBanner] }),
        Row({
          width: '100%',
          gap: 8,
          paddingTop: 8,
          paddingLeft: 16,
          paddingRight: 16,
          children: [
            bigButton('explore', t('worldTitle'), t('worldByCountry'), () => goTo('/radio/mundo')),
            bigButton('shuffle', t('worldSurprise'), t('worldRandomStation'), async() => {
              try {
                const list = await radio.random();
                if (!list.length) throw new Error('empty');
                const station = list[0];
                library.addStationRecent(station);
                player.playStation(radio.toTrack(station), list.map(radio.toTrack));
              } catch {
                toast(t('worldSurpriseError'), 'error');
              }
            }),
          ],
        }),
        favourites.length
          ? sectionTitle(t('radioFavorites'), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 })
          : null,
        ...favourites.map((station, index) => stationTile(station, favourites, index)),
        recent.length
          ? sectionTitle(t('radioRecent'), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 })
          : null,
        recent.length ? hScroll(recent.map((station, index) => recentCard(station, recent, index)), 12) : null,
        !favourites.length && !recent.length
          ? Text({ text: t('radioEmptyHint'), size: 14, color: tokens.textDim, paddingLeft: 16, paddingRight: 16, paddingTop: 8, lineHeight: 1.4 })
          : null,
        sectionTitle(t('radioPopularIn', { country: countryName(country) }), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
        topHost,
      ].filter(Boolean),
    });
    radio
      .top(country)
      .then((stations) => {
        topHost.update({
          children: stations.slice(0, 30).map((station, index) => stationTile(station, stations, index)),
        });
      })
      .catch (() => {
        topHost.update({ children: [emptyState('cloud_off', t('radioLoadError'), t('radioLoadErrorRetry'))] });
      });
  };

  const paintMain = () => {
    if (results) {
      paintSearchHead();
      idleHost.update({ children: [] });
      paintResults(results);
    } else {
      searchHead.update({ children: [] });
      resultsHost.update({ children: [] });
      paintIdle();
    }
  };

  paintChips();
  paintMain();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingTop: 16,
    paddingBottom: 24,
    gap: 8,
    children: [
      Row({
        width: '100%',
        gap: 12,
        paddingLeft: 16,
        paddingRight: 12,
        alignItems: 'center',
        children: [
          Text({ text: t('radioLive'), size: 24, weight: '700', color: tokens.text, flex: 1 }),
          countryPill,
        ],
      }),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, paddingTop: 4, children: [field] }),
      chipsHost,
      statusHost,
      searchHead,
      resultsHost,
      idleHost,
    ],
  });
};
