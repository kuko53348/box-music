// screens/world.js — "Explorar el mundo": the countries Radio Browser knows,
// grouped by continent, with a search and the surprise button. A country opens
// its most listened stations.
import { Container, Row, Column, Text, Icon, Input, Button, goTo, goBack, useParams } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { leaveScreen } from '../core/navigation.js';
import { flagOf, countryName } from '../core/format.js';
import { settings } from '../core/prefs.js';
import { radio } from '../data/radio.js';
import { library } from '../data/library.js';
import { player } from '../data/player.js';
import { continents, continentLabel, continentOf } from '../data/countries.js';
import { iconButton, emptyState, sectionTitle, toast } from '../ui/components.js';
import { stationTile } from './radio.js';

const plain = (text) =>
  String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const surprise = () => {
  radio
    .random(1)
    .then((list) => {
      const station = list[0];
      if (!station) throw new Error('empty');
      library.addStationRecent(station);
      player.playStation(radio.toTrack(station), [radio.toTrack(station)]);
    })
    .catch (() => toast(t('worldSurpriseError'), 'error'));
};

export const WorldScreen = () => {
  let countries = [];
  let query = '';
  let continent = null;
  let failed = false;

  const listHost = Column({ width: '100%', gap: 4 });
  const chipsHost = Row({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16, wrap: 'wrap' });
  const mine = () => String(settings.get().radioCountry || '').toUpperCase();

  const paint = () => {
    if (failed) {
      listHost.update({
        children: [
          emptyState('cloud_off', t('worldCountriesError'), null, Button({ text: t('commonRetry'), variant: 'outlined', onPress: () => load() })),
        ],
      });
      return;
    }
    const text = plain(query);
    const pool = countries.filter(
      (country) => (!text || plain(country.name).includes(text)) && (!continent || country.continent === continent),
    );
    if (!pool.length) {
      listHost.update({ children: [emptyState('search_off', t('worldNoMatch'), null)] });
      return;
    }
    const children = [];
    for (const key of continents()) {
      const group = pool.filter((country) => country.continent === key);
      if (!group.length) continue;
      children.push(sectionTitle(continentLabel(key), t('worldCountries', { count: group.length }), { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }));
      for (const country of group) {
        children.push(
          Row({
            width: '100%',
            gap: 12,
            height: 56,
            paddingLeft: 16,
            paddingRight: 16,
            alignItems: 'center',
            cursor: 'pointer',
            onPress: () => goTo(`/radio/mundo/${country.code}`),
            children: [
              Text({ text: flagOf(country.code), size: 24 }),
              Column({
                flex: 1,
                gap: 4,
                children: [
                  Text({ text: country.name, size: 16, weight: country.code === mine() ? '700' : '500', color: tokens.text, lineClamp: 1 }),
                  Text({ text: t('radioStationCount', { count: country.stations }), size: 12, color: tokens.textDim }),
                ],
              }),
              country.code === mine()
                ? Text({ text: t('worldYourCountry'), size: 12, weight: '600', color: tokens.accent })
                : Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
            ],
          }),
        );
      }
    }
    listHost.update({ children });
  };

  const paintChips = () => {
    const options = [{ key: null, label: t('worldAll') }].concat(continents().map((key) => ({ key, label: continentLabel(key) })));
    chipsHost.update({
      children: options.map((item) => {
        const active = continent === item.key;
        return Container({
          height: 40,
          minHeight: 40,
          paddingLeft: 16,
          paddingRight: 16,
          borderRadius: 999,
          bgColor: active ? tokens.accentSoft : tokens.surface2,
          border: `1px solid ${active ? tokens.accent : tokens.border}`,
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          onPress: () => {
            continent = item.key;
            paintChips();
            paint();
          },
          children: [Text({ text: item.label, size: 14, weight: '600', color: active ? tokens.accent : tokens.textDim, lineClamp: 1 })],
        });
      }),
    });
  };

  const field = Input({
    placeholder: t('worldSearchHint', { countries: countries.length, stations: countries.reduce((sum, c) => sum + c.stations, 0) }),
    iconLeft: 'search',
    iconColor: tokens.textDim,
    iconSize: 20,
    clearable: true,
    fullWidth: true,
    variant: 'filled',
    borderRadius: 12,
    onChange: (value) => {
      query = value;
      paint();
    },
  });

  const load = () => {
    failed = false;
    listHost.update({
      children: [
        Row({
          width: '100%',
          gap: 8,
          padding: 24,
          justifyContent: 'center',
          children: [Icon({ name: 'progress_activity', size: 18, color: tokens.accent }), Text({ text: t('globeLoading'), size: 14, color: tokens.textDim })],
        }),
      ],
    });
    radio
      .countries()
      .then((list) => {
        countries = list.map((country) => ({ ...country, continent: continentOf(country.code) }));
        paint();
      })
      .catch (() => {
        failed = true;
        paint();
      });
  };

  paintChips();
  load();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 32,
    children: [
      Row({
        width: '100%',
        gap: 8,
        paddingTop: 8,
        paddingLeft: 8,
        paddingRight: 8,
        alignItems: 'center',
        children: [
          iconButton('arrow_back', t('commonClose'), () => leaveScreen()),
          Text({ text: t('worldTitle'), size: 24, weight: '700', color: tokens.text, flex: 1, lineClamp: 1 }),
          iconButton('shuffle', t('worldSurprise'), surprise),
        ],
      }),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [field] }),
      Container({ height: 8 }),
      chipsHost,
      Container({ height: 8 }),
      listHost,
    ],
  });
};

export const CountryScreen = () => {
  const params = useParams() || {};
  const code = String(params.code || '').toUpperCase();
  const name = countryName(code, code);
  const listHost = Column({ width: '100%', gap: 4 });

  const paint = (stations) => {
    if (!stations.length) {
      listHost.update({
        children: [
          emptyState('radio', t('worldNoStations'), null, Button({ text: t('commonRetry'), variant: 'outlined', onPress: () => load() })),
        ],
      });
      return;
    }
    listHost.update({
      children: stations.map((station, index) => stationTile(station, stations, index)),
    });
  };

  const load = () => {
    listHost.update({
      children: [
        Row({
          width: '100%',
          gap: 8,
          padding: 24,
          justifyContent: 'center',
          children: [Icon({ name: 'progress_activity', size: 18, color: tokens.accent }), Text({ text: t('globeLoading'), size: 14, color: tokens.textDim })],
        }),
      ],
    });
    radio
      .top(code)
      .then(paint)
      .catch (() => {
        listHost.update({ children: [emptyState('cloud_off', t('radioLoadError'), t('radioLoadErrorRetry'))] });
      });
  };

  const useAsMine = () => {
    settings.set({ radioCountry: code });
    toast(t('worldNowYourCountry', { name }), 'success');
  };

  load();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 32,
    children: [
      Row({
        width: '100%',
        gap: 8,
        paddingTop: 8,
        paddingLeft: 8,
        paddingRight: 8,
        alignItems: 'center',
        children: [
          iconButton('arrow_back', t('commonClose'), () => leaveScreen()),
          Text({ text: flagOf(code), size: 24 }),
          Text({ text: name, size: 24, weight: '700', color: tokens.text, flex: 1, lineClamp: 1 }),
        ],
      }),
      Container({
        width: '100%',
        paddingLeft: 16,
        paddingRight: 16,
        paddingTop: 8,
        paddingBottom: 8,
        children: [
          Button({
            text: t('worldUseAsMyCountry'),
            icon: 'place',
            variant: 'outlined',
            onPress: useAsMine,
          }),
        ],
      }),
      sectionTitle(t('radioPopularIn', { country: name }), null, { paddingTop: 8, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
      listHost,
    ],
  });
};
