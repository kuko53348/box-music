// screens/globe.js — "Globo de radios": the world under the finger. The Flutter
// app draws a 3D sphere; the web build uses the framework's own tile map, which
// pans and zooms the same way, drops one pin per city and plays its stations.
import { Container, Row, Column, Text, Icon, Maps, goTo, goBack } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { leaveScreen } from '../core/navigation.js';
import { flagOf } from '../core/format.js';
import { settings } from '../core/prefs.js';
import { radio } from '../data/radio.js';
import { library } from '../data/library.js';
import { player } from '../data/player.js';
import { iconButton, sectionTitle, emptyState, toast } from '../ui/components.js';
import { stationTile } from './radio.js';

const DARK_TILES = 'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png';

export const GlobeScreen = () => {
  let places = [];
  let selected = null;

  const hintHost = Column({ width: '100%', gap: 4 });
  const listHost = Column({ width: '100%', gap: 4 });
  const mapHost = Container({ width: '100%', borderRadius: 12, overflow: 'hidden' });

  const paintList = () => {
    if (!selected) {
      listHost.update({
        children: [emptyState('touch_app', t('globeListen'), t('globeBannerEmpty'))],
      });
      return;
    }
    const label = `${flagOf(selected.countryCode)} ${selected.name}`.trim();
    listHost.update({
      children: [
        sectionTitle(label, null, { paddingTop: 8, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
        ...selected.stations.slice(0, 40).map((station, index) => stationTile(station, selected.stations, index)),
      ],
    });
  };

  const paintHint = () => {
    hintHost.update({
      children: [
        Text({
          text: t('globeHint', { stations: places.reduce((sum, place) => sum + place.stations.length, 0), places: places.length }),
          size: 12,
          color: tokens.textDim,
          lineHeight: 1.4,
          paddingLeft: 16,
          paddingRight: 16,
        }),
      ],
    });
  };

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

  const positionFor = (list) => {
    const code = String(settings.get().radioCountry || '').toUpperCase();
    const mine = list.filter((place) => place.countryCode === code);
    return mine[0] || list[0] || null;
  };

  const paintMap = () => {
    mapHost.update({
      children: [
        Maps({
          height: 320,
          width: '100%',
          center: selected ? [selected.lat, selected.lon] : [5, -20],
          zoom: selected ? 5 : 1,
          minZoom: 1,
          maxZoom: 12,
          tileUrl: DARK_TILES,
          attribution: '© OpenStreetMap · © CARTO',
          markers: places.slice(0, 120).map((place) => ({
            position: { lat: place.lat, lng: place.lon },
            id: place.id,
            label: place.name,
            color: tokens.accent,
            data: place.id,
          })),
          markerColor: tokens.accent,
          onMarkerClick: (marker) => {
            const found = places.find((place) => place.id === (marker?.data || marker?.id));
            if (!found) return;
            selected = found;
            paintList();
            paintMap();
          },
        }),
      ],
    });
  };

  radio
    .places()
    .then((list) => {
      places = list;
      selected = positionFor(list);
      paintHint();
      paintMap();
      paintList();
    })
    .catch ((error) => {
      hintHost.update({ children: [Text({ text: String(error?.message || error), size: 12, color: tokens.danger })] });
      listHost.update({ children: [emptyState('cloud_off', t('radioLoadError'), t('radioLoadErrorRetry'))] });
    });

  paintHint();
  paintMap();
  paintList();

  return Column({
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      Row({
        width: '100%',
        gap: 8,
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 8,
        paddingRight: 8,
        alignItems: 'center',
        children: [
          iconButton('arrow_back', t('commonClose'), () => leaveScreen()),
          Text({ text: t('globeTitle'), size: 24, weight: '700', color: tokens.text, flex: 1, lineClamp: 1 }),
          iconButton('shuffle', t('worldSurprise'), surprise),
        ],
      }),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [mapHost] }),
      hintHost,
      listHost,
      Container({
        width: '100%',
        padding: 16,
        children: [
          Row({
            width: '100%',
            gap: 8,
            alignItems: 'center',
            cursor: 'pointer',
            onPress: () => goTo('/radio/mundo'),
            children: [
              Icon({ name: 'public', size: 18, color: tokens.accent }),
              Text({ text: t('worldByCountry'), size: 14, weight: '600', color: tokens.accent, flex: 1 }),
              Icon({ name: 'chevron_right', size: 18, color: tokens.accent }),
            ],
          }),
        ],
      }),
    ],
  });
};
