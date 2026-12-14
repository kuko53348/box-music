// screens/artist.js — the artist and album pages opened from a search result:
// a round (or square) cover, the name, how many songs, and the list. The rows
// come from the last search page; the library supplies anything of that artist
// the reader already owns.
import { Container, Row, Column, Text, Icon, Button, goBack, useParams } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { leaveScreen } from '../core/navigation.js';
import { countText, artistLabel } from '../core/format.js';
import { library } from '../data/library.js';
import { searchCache } from '../data/searchCache.js';
import { player } from '../data/player.js';
import { trackTile, coverArt, emptyState, iconButton, selectionActionBar, toast } from '../ui/components.js';
import { trackMenu } from '../ui/trackMenu.js';
import { addToPlaylistSheet } from '../ui/sheets.js';

const roundButton = (icon, label, onPress, options = {}) =>
  Container({
    width: 44,
    height: 44,
    borderRadius: 999,
    bgColor: options.filled ? tokens.accent : tokens.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': label,
    onPress,
    children: [Icon({ name: icon, size: 24, color: options.filled ? tokens.accentInk : tokens.text })],
  });

const detail = ({ title, subtitle, cover, tracks, shape }) => {
  const playAll = () => tracks.length && player.playQueue(tracks, 0, 'songs');

  // Multi-select over the song list: while it is on, a row tap toggles its
  // check instead of playing, and the bar acts on the whole selection.
  let selecting = false;
  const selectedIds = new Set();
  const listHost = Column({ width: '100%' });
  const barHost = Column({ width: '100%' });
  const selectedTracks = () => tracks.filter((track) => selectedIds.has(track.id));
  const paintList = () => {
    listHost.update({
      children: tracks.length
        ? tracks.map((track, index) =>
            trackTile(track, {
              selected: selecting ? selectedIds.has(track.id) : undefined,
              onPress: () => (selecting ? toggle(track) : player.playQueue(tracks, index, 'songs')),
              onLongPress: () => {
                selecting = true;
                toggle(track);
              },
              onMenu: selecting ? undefined : () => trackMenu(track),
              owned: library.isDownloaded(track.id) || track.source === 'local',
              subtitle: `${artistLabel(track.artist)}${track.album ? ` · ${track.album}` : ''}`,
            }),
          )
        : [emptyState('search_off', t('searchNoResults'), t('searchTryOtherWords'))],
    });
    paintBar();
  };
  const toggle = (track) => {
    if (selectedIds.has(track.id)) selectedIds.delete (track.id);
    else selectedIds.add(track.id);
    paintList();
  };
  const exitSelection = () => {
    selecting = false;
    selectedIds.clear();
    paintList();
  };
  const paintBar = () => {
    if (selecting) {
      const chosen = selectedTracks();
      barHost.update({
        children: [
          Container({
            width: '100%',
            paddingLeft: 16,
            paddingRight: 16,
            children: [
              selectionActionBar({
                count: chosen.length,
                onCancel: exitSelection,
                onPlay: () => {
                  if (chosen.length) player.playQueue(chosen, 0, 'songs');
                },
                onPlaylist: () => {
                  if (chosen.length) addToPlaylistSheet(chosen);
                },
                onFavorite: () => {
                  let added = 0;
                  for (const track of chosen) {
                    if (!library.isLiked(track.id)) {
                      library.toggleLike(track);
                      added += 1;
                    }
                  }
                  toast(t('commonSongCount', { count: added }), added ? 'success' : 'normal');
                  exitSelection();
                },
              }),
            ],
          }),
        ],
      });
      return;
    }
    barHost.update({
      children: tracks.length
        ? [
            Row({
              width: '100%',
              justifyContent: 'flex-end',
              paddingLeft: 16,
              paddingRight: 16,
              children: [
                Button({
                  text: 'Seleccionar',
                  icon: 'checklist',
                  variant: 'text',
                  onPress: () => {
                    selecting = true;
                    paintList();
                  },
                }),
              ],
            }),
          ]
        : [],
    });
  };
  paintList();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      Row({
        width: '100%',
        gap: 8,
        paddingTop: 8,
        paddingLeft: 8,
        paddingRight: 16,
        alignItems: 'center',
        children: [iconButton('arrow_back', t('commonClose'), () => leaveScreen())],
      }),
      Column({
        width: '100%',
        gap: 16,
        paddingTop: 16,
        paddingBottom: 16,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'center',
        children: [
          Container({ width: 140, height: 140, borderRadius: shape, overflow: 'hidden', children: [coverArt(cover, 140, shape)] }),
          Column({
            gap: 4,
            alignItems: 'center',
            children: [
              Text({ text: title, size: 24, weight: '700', color: tokens.text, align: 'center', lineClamp: 2 }),
              Text({ text: subtitle, size: 14, color: tokens.textDim, align: 'center' }),
            ],
          }),
          Row({
            gap: 12,
            children: [
              roundButton('play_arrow', t('homePlayAll'), playAll, { filled: true }),
              roundButton('shuffle', t('commonShuffle'), () => {
                if (tracks.length) player.playQueue([...tracks].sort(() => Math.random() - 0.5), 0, 'songs');
              }),
            ],
          }),
        ],
      }),
      barHost,
      listHost,
    ],
  });
};

export const ArtistScreen = () => {
  const params = useParams() || {};
  const name = decodeURIComponent(String(params.name || ''));
  const cached = searchCache.get().filter((track) => String(track.artist || '') === name);
  const owned = library.known().filter((track) => String(track.artist || '') === name);
  const seen = new Set();
  const tracks = [...cached, ...owned].filter((track) => track && seen.add(track.id));
  return detail({
    title: name || t('commonUnknownArtist'),
    subtitle: countText(tracks.length),
    cover: tracks[0] || null,
    tracks,
    shape: 999,
  });
};

export const AlbumScreen = () => {
  const params = useParams() || {};
  const name = decodeURIComponent(String(params.name || ''));
  // The search cache is memory only: on a reload or a shared link it is empty
  // and the album read as "no songs" while the library still had them. Merge
  // it with what the library knows, like the artist page does.
  const cached = searchCache.get().filter((track) => String(track.album || '') === name);
  const owned = library.known().filter((track) => String(track.album || '') === name);
  const seen = new Set();
  const tracks = [...cached, ...owned].filter((track) => track && seen.add(track.id));
  const subtitle = tracks.length ? artistLabel(tracks[0].artist) : '';
  return detail({
    title: name,
    subtitle: tracks.length ? `${subtitle} · ${countText(tracks.length)}` : t('commonSongCount', { count: 0 }),
    cover: tracks[0] || null,
    tracks,
    shape: 12,
  });
};
