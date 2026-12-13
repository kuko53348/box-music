// screens/home.js — Inicio: the greeting, the battery hint, "Para ti", what you
// played last, your mixes, the genre grid and your recent searches. Same order
// and same sizes as the Android home screen.
import { Column, Row, Text, Icon, Container, goTo } from 'flet-box';
import { tokens, genreGradients } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { greeting } from '../core/format.js';
import { settings } from '../core/prefs.js';
import { library } from '../data/library.js';
import { buildMixes, mixMinSongs } from '../data/mixes.js';
import { forYou, forYouSeeds } from '../data/recommend.js';
import { player } from '../data/player.js';
import {
  sectionTitle,
  cardTile,
  mixTile,
  hScroll,
  genreTile,
  banner,
} from '../ui/components.js';

const GENRES = [
  { name: 'Salsa', search: 'Salsa', gradient: genreGradients.salsa },
  { name: 'Reguetón', label: 'radioGenreReggaeton', search: 'Reggaeton', gradient: genreGradients.reggaeton },
  { name: 'Vallenato', search: 'Vallenato', gradient: genreGradients.vallenato },
  { name: 'Electrónica', label: 'radioGenreElectronic', search: 'Electronica', gradient: genreGradients.electronica },
  { name: 'Popular', label: 'radioGenrePopular', search: 'Popular', gradient: genreGradients.popular },
  { name: 'Pop', search: 'Pop', gradient: genreGradients.pop },
  { name: 'Rap', search: 'Rap', gradient: genreGradients.rap },
  { name: 'Rock en español', label: 'homeGenreSpanishRock', search: 'Rock en español', gradient: genreGradients.rock },
];

const logo = () =>
  Container({
    width: 40,
    height: 40,
    borderRadius: 12,
    gradient: tokens.logoGradient,
    alignItems: 'center',
    justifyContent: 'center',
    children: [Icon({ name: 'music_note', size: 22, color: tokens.white })],
  });

const search = (query) => goTo(`/buscar?q=${encodeURIComponent(query)}`);

const greetingText = () => {
  const name = String(settings.get().name || '').trim();
  const hello = greeting();
  return name ? t('homeGreetingName', { greeting: hello, name }) : hello;
};

const SECTION = { paddingTop: 24, paddingBottom: 12, paddingLeft: 16, paddingRight: 16 };

const playCollection = (tracks, start = 0) => {
  if (tracks.length) player.playQueue(tracks, start, 'songs');
};

const recentRow = (tracks) =>
  hScroll(tracks.map((track, index) => cardTile(track, () => playCollection(tracks, index), 124)));

export const HomeScreen = () => {
  const recent = library.recentlyPlayed(12);
  const mixes = buildMixes();
  const known = library.known().length;
  const searches = library.get().searches;

  const header = Row({
    width: '100%',
    gap: 12,
    paddingTop: 16,
    paddingBottom: 4,
    paddingLeft: 16,
    paddingRight: 16,
    alignItems: 'center',
    children: [
      logo(),
      Text({ text: greetingText(), size: 24, weight: '700', color: tokens.text, letterSpacing: -0.3, flex: 1, lineClamp: 2 }),
    ],
  });

  // ---- Para ti ------------------------------------------------------------
  const forYouTitle = Text({ text: t('homeForYou'), size: 18, weight: '700', color: tokens.text });
  const seedLabel = Text({ text: forYouSeeds(), size: 14, color: tokens.textDim, lineClamp: 2 });
  const forYouHost = Container({ width: '100%' });
  let forYouTracks = [];

  const playForYou = () => playCollection(forYouTracks);
  const refresh = () => {
    refreshIcon.update({ name: 'hourglass_top' });
    forYou()
      .then((data) => {
        forYouTracks = data.tracks;
        seedLabel.update({ text: data.label });
        forYouHost.update({ children: [recentRow(data.tracks)] });
      })
      .catch (() => {
        seedLabel.update({ text: t('homeForYouError') });
      })
      .finally(() => refreshIcon.update({ name: 'refresh' }));
  };

  const refreshIcon = Icon({ name: 'refresh', size: 20, color: tokens.textDim });
  const refreshButton = Container({
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('homeOtherRecommendations'),
    onPress: refresh,
    children: [refreshIcon],
  });
  const playButton = Container({
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('homePlayAll'),
    onPress: playForYou,
    children: [Icon({ name: 'play_arrow', size: 24, color: tokens.accent })],
  });

  const forYouSection = Column({
    width: '100%',
    children: [
      Row({
        width: '100%',
        paddingTop: 24,
        paddingBottom: 8,
        paddingLeft: 16,
        paddingRight: 8,
        alignItems: 'center',
        gap: 4,
        children: [
          Column({ flex: 1, gap: 4, children: [forYouTitle, seedLabel] }),
          playButton,
          refreshButton,
        ],
      }),
      forYouHost,
    ],
  });

  forYou()
    .then((data) => {
      forYouTracks = data.tracks;
      seedLabel.update({ text: data.label });
      forYouHost.update({ children: data.tracks.length ? [recentRow(data.tracks)] : [] });
    })
    .catch (() => {});

  // ---- mixes --------------------------------------------------------------
  const mixesBlock = mixes.length
    ? [
        sectionTitle(t('homeYourMixes'), null, SECTION),
        hScroll(
          mixes.slice(0, 10).map((mix) => mixTile(mix, () => goTo(`/mix/${encodeURIComponent(mix.id)}`), 144)),
        ),
      ]
    : [
        Row({
          width: '100%',
          gap: 12,
          paddingTop: 16,
          paddingLeft: 16,
          paddingRight: 16,
          children: [
            Icon({ name: 'auto_awesome', size: 20, color: tokens.textFaint }),
            Text({
              text: t('homeMixesHint', { count: Math.max(1, mixMinSongs - known) }),
              size: 14,
              color: tokens.textDim,
              lineHeight: 1.4,
              flex: 1,
            }),
          ],
        }),
      ];

  // ---- explorar -----------------------------------------------------------
  const genres = Container({
    width: '100%',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 16,
    children: GENRES.map((genre) =>
      genreTile(genre.label ? t(genre.label) : genre.name, genre.gradient, () => search(genre.search)),
    ),
  });

  const recentSearches = searches.length
    ? [
        sectionTitle(t('homeRecentSearches'), null, SECTION),
        Container({
          width: '100%',
          paddingLeft: 16,
          paddingRight: 16,
          paddingBottom: 16,
          children: [
            Row({
              gap: 8,
              wrap: 'wrap',
              children: searches.slice(0, 8).map((query) =>
                Row({
                  gap: 8,
                  height: 40,
                  paddingLeft: 12,
                  paddingRight: 12,
                  borderRadius: 999,
                  bgColor: tokens.surface2,
                  alignItems: 'center',
                  cursor: 'pointer',
                  onPress: () => search(query),
                  children: [
                    Icon({ name: 'history', size: 16, color: tokens.textDim }),
                    Text({ text: query, size: 14, color: tokens.textDim, lineClamp: 1 }),
                  ],
                }),
              ),
            }),
          ],
        }),
      ]
    : [];

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      header,
      Container({
        width: '100%',
        paddingTop: 12,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          banner('battery_charging_full', t('homeBatteryTitle'), t('homeBatteryBody'), () => goTo('/ajustes/bateria')),
        ],
      }),
      forYouSection,
      recent.length ? sectionTitle(t('homeRecentlyPlayed'), null, SECTION) : null,
      recent.length ? recentRow(recent) : null,
      ...mixesBlock,
      sectionTitle(t('homeExplore'), null, SECTION),
      genres,
      ...recentSearches,
    ].filter(Boolean),
  });
};
