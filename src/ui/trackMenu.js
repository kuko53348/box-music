// ui/trackMenu.js — the ⋮ panel every list opens. Same actions as the Android
// app: play next, queue, playlist, download, like, genre, artist radio.
import { BottomSheet, Column, Row, Text, Icon, Button } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { artistLabel, cleanTitle } from '../core/format.js';
import { library } from '../data/library.js';
import { downloads } from '../data/downloads.js';
import { player } from '../data/player.js';
import { addToPlaylistSheet, newPlaylistSheet } from './sheets.js';
import { coverArt, toast } from './components.js';

const action = (icon, label, onPress, options = {}) => {
  const { color, trailing } = options;
  return Row({
    width: '100%',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 16,
    paddingRight: 16,
    alignItems: 'center',
    cursor: 'pointer',
    onPress,
    children: [
      Icon({ name: icon, size: 22, color: color || tokens.textDim }),
      Text({ text: label, size: 16, color: color || tokens.text, flex: 1, lineClamp: 1 }),
      trailing || null,
    ].filter(Boolean),
  });
};

/**
 * Opens the sheet for one track. `options.onRemove` adds "quitar de esta
 * lista" and `options.removeLabel` its label.
 * @param {any} track
 * @param {{ onRemove?: () => void, removeLabel?: string }} [options]
 */
export const trackMenu = (track, options = {}) => {
  const { onRemove, removeLabel } = options;
  const liked = library.isLiked(track.id);
  const saved = downloads.isDownloaded(track.id);
  const task = downloads.task(track.id);

  const close = () => sheet.close();

  const downloadLabel = task && (task.status === 'downloading' || task.status === 'queued')
    ? task.status === 'queued'
      ? t('dlQueued')
      : t('dlProgress', { percent: task.progress })
    : saved
      ? t('trackDownloaded')
      : t('trackDownload');

  const content = Column({
    width: '100%',
    paddingBottom: 8,
    children: [
      Row({
        width: '100%',
        gap: 12,
        paddingTop: 4,
        paddingBottom: 12,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'center',
        children: [
          coverArt(track, 44, 10),
          Column({
            flex: 1,
            gap: 4,
            children: [
              Text({ text: cleanTitle(track.title), size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
              Text({ text: [artistLabel(track.artist), track.album].filter(Boolean).join(' · '), size: 14, color: tokens.textDim, lineClamp: 1 }),
            ],
          }),
        ],
      }),
      action('favorite', liked ? t('trackUnlike') : t('trackLike'), () => {
        const now = library.toggleLike(track);
        toast(now ? t('trackLiked') : t('trackUnliked'), 'normal');
        close();
      }, { color: liked ? tokens.like : undefined, trailing: liked ? Icon({ name: 'favorite', size: 20, color: tokens.like }) : null }),
      action('playlist_add', t('trackAddToPlaylist'), () => {
        close();
        addToPlaylistSheet(track);
      }),
      action('queue_play_next', t('trackPlayNext'), () => {
        player.addToQueue(track, true);
        toast(t('trackPlayNextDone'), 'success');
        close();
      }),
      action('queue_music', t('trackAddToQueue'), () => {
        player.addToQueue(track);
        toast(t('trackAddToQueueDone'), 'success');
        close();
      }),
      action('download', downloadLabel, () => {
        if (saved) {
          downloads.remove(track);
          close();
          return;
        }
        if (task) {
          downloads.cancel(track.id);
          toast(t('trackCancelDownload'), 'normal');
          close();
          return;
        }
        downloads.start(track).then((started) => {
          if (started) toast(t('trackDownloading', { title: track.title }), 'success');
        });
        close();
      }, { color: saved ? tokens.accent : undefined }),
      action('radio', t('trackStartRadio'), () => {
        close();
        if (track.artist) window.location.hash = `#/radio?artist=${encodeURIComponent(track.artist)}`;
        else import('flet-box').then(({ goTo }) => goTo(`/buscar?q=${encodeURIComponent(track.title)}`));
      }),
      action('search', t('trackMoreFrom', { artist: artistLabel(track.artist) }), () => {
        close();
        import('flet-box').then(({ goTo }) => goTo(`/buscar/artista/${encodeURIComponent(track.artist || track.title)}`));
      }),
      onRemove
        ? action('delete', removeLabel || t('trackRemoveFromPlaylist'), () => {
            close();
            onRemove();
          }, { color: tokens.danger })
        : null,
    ].filter(Boolean),
  });

  const sheet = BottomSheet({
    title: t('trackMoreOptions'),
    content,
    showCloseButton: true,
    backgroundColor: tokens.surface,
  });
  sheet.open();
  return sheet;
};

export { newPlaylistSheet };
