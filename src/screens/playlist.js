// screens/playlist.js — one list: its mosaic, name and count, the play and
// shuffle actions, and the songs. The same header serves a playlist and an
// automatic mix; only the actions differ.
import { Container, Row, Column, Text, Icon, goTo, useParams } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { countText } from '../core/format.js';
import { library } from '../data/library.js';
import { buildMixes } from '../data/mixes.js';
import { player } from '../data/player.js';
import { trackTile, coverGrid, emptyState, iconButton, toast } from '../ui/components.js';
import { addToPlaylistSheet, confirmDialog, promptName, newPlaylistSheet } from '../ui/sheets.js';
import { trackMenu } from '../ui/trackMenu.js';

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

const header = (cover, title, subtitle, actions) =>
  Column({
    width: '100%',
    gap: 16,
    paddingTop: 24,
    paddingLeft: 16,
    paddingRight: 16,
    alignItems: 'center',
    children: [
      cover,
      Column({
        gap: 4,
        alignItems: 'center',
        children: [
          Text({ text: title, size: 24, weight: '700', color: tokens.text, align: 'center', lineClamp: 2 }),
          Text({ text: subtitle, size: 14, color: tokens.textDim, align: 'center' }),
        ],
      }),
      Row({ gap: 12, alignItems: 'center', children: actions }),
    ],
  });

export const PlaylistScreen = () => {
  const params = useParams() || {};
  const id = String(params.id || '');
  const playlist = library.playlist(id);

  if (!playlist) {
    return Column({
      width: '100%',
      maxWidth: 640,
      alignSelf: 'center',
      children: [emptyState('queue_music', t('playlistGone'), null, roundButton('arrow_back', t('commonClose'), () => goTo('/biblioteca')))],
    });
  }

  const listHost = Column({ width: '100%', gap: 4 });

  const paint = () => {
    const current = library.playlist(id);
    const tracks = current ? current.tracks : [];
    listHost.update({
      children: tracks.length
        ? tracks.map((track, index) =>
            trackTile(track, {
              onPress: () => player.playQueue(tracks, index, 'songs'),
              onMenu: () =>
                trackMenu(track, {
                  onRemove: () => {
                    library.removeFromPlaylist(id, track.id);
                    paint();
                    toast(t('playlistRemoved', { title: track.title }), 'normal');
                  },
                }),
              subtitle: track.artist,
            }),
          )
        : [emptyState('queue_music', t('playlistEmptyTitle'), t('playlistEmptyText'))],
    });
  };

  paint();
  const tracks = playlist.tracks;

  const more = iconButton('more_vert', t('playlistOptions'), () => {
    const sheet = import('flet-box').then(({ BottomSheet, Row: R, Text: T, Icon: I }) => {
      const row = (icon, label, onPress, color) =>
        R({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress,
          children: [I({ name: icon, size: 22, color: color || tokens.textDim }), T({ text: label, size: 16, color: color || tokens.text, flex: 1 })],
        });
      const panel = BottomSheet({
        title: t('playlistOptions'),
        backgroundColor: tokens.surface,
        content: Column({
          width: '100%',
          children: [
            row('edit', t('playlistRename'), () => {
              panel.close();
              promptName({ title: t('playlistRenameTitle'), hint: t('playlistNameHint'), initial: playlist.name, onDone: (name) => {
                library.renamePlaylist(id, name);
                goTo(`/lista/${encodeURIComponent(id)}`);
              } });
            }),
            row('playlist_add', t('collAddAllToList'), () => {
              panel.close();
              addToPlaylistSheet(tracks);
            }),
            row('delete', t('playlistDeleteAction'), () => {
              panel.close();
              confirmDialog({
                title: t('playlistDeleteTitle'),
                text: t('playlistDeleteText', { name: playlist.name }),
                onConfirm: () => {
                  library.deletePlaylist(id);
                  goTo('/biblioteca');
                },
              });
            }, tokens.danger),
          ],
        }),
      });
      panel.open();
    });
    return sheet;
  });

  const actions = [
    roundButton('play_arrow', t('homePlayAll'), () => player.playQueue(tracks, 0, 'songs'), { filled: true }),
    roundButton('shuffle', t('commonShuffle'), () => {
      player.playQueue([...tracks].sort(() => Math.random() - 0.5), 0, 'songs');
    }),
    more,
  ];

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      header(coverGrid(tracks, 120, 12), playlist.name, t('libListSubtitle', { songs: countText(tracks.length) }), actions),
      listHost,
    ],
  });
};

export const MixScreen = () => {
  const params = useParams() || {};
  const id = decodeURIComponent(String(params.id || ''));
  const mix = buildMixes().find((item) => item.id === id);

  if (!mix) {
    return Column({ width: '100%', maxWidth: 640, alignSelf: 'center', children: [emptyState('auto_awesome', t('collEmptyTitle'), t('collMixKind', { subtitle: id }))] });
  }

  const tracks = mix.tracks;
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      header(
        coverGrid(tracks, 120, 12),
        mix.title,
        t('collMixKind', { subtitle: mix.subtitle }),
        [
          roundButton('play_arrow', t('homePlayAll'), () => player.playQueue(tracks, 0, 'songs'), { filled: true }),
          roundButton('shuffle', t('commonShuffle'), () => player.playQueue([...tracks].sort(() => Math.random() - 0.5), 0, 'songs')),
          iconButton('playlist_add', t('collAddAllToList'), () => addToPlaylistSheet(tracks)),
        ],
      ),
      ...tracks.map((track, index) =>
        trackTile(track, {
          onPress: () => player.playQueue(tracks, index, 'songs'),
          onMenu: () => trackMenu(track),
          subtitle: track.artist,
        }),
      ),
    ],
  });
};

export { newPlaylistSheet };
