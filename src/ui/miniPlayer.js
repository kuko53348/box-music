// ui/miniPlayer.js — the floating card above the tabs: what is playing, one
// tap to open the full screen, and the two controls a queue actually needs
// (pause and next, like the Android app). It repaints its own labels; it never
// rebuilds the screen below it.
import { Container, Row, Column, Text, Icon, ProgressBar, goTo } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { artistLabel } from '../core/format.js';
import { player } from '../data/player.js';
import { coverArt, iconButton } from './components.js';

export const miniPlayer = () => {
  let lastTrackId = null;
  let lastPlaying = null;

  const coverSlot = Container({ width: 44, height: 44, borderRadius: 12, overflow: 'hidden' });
  const title = Text({ text: '', size: 14, weight: '600', color: tokens.text, lineClamp: 1, overflow: 'hidden', whiteSpace: 'nowrap' });
  const artist = Text({ text: '', size: 12, color: tokens.textDim, lineClamp: 1, overflow: 'hidden', whiteSpace: 'nowrap' });
  const progress = ProgressBar({
    value: 0,
    max: 100,
    height: 2,
    color: tokens.accent,
    backgroundColor: tokens.surface3,
    borderRadius: 0,
    width: '100%',
  });

  const playButton = Container({
    width: 48,
    height: 48,
    minWidth: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('playPause'),
    onPress: (event) => {
      event?.stopPropagation?. ();
      player.toggle();
    },
    children: [Icon({ name: 'play_arrow', size: 24, color: tokens.text })],
  });

  const card = Container({
    width: '100%',
    bgColor: tokens.surface2,
    border: `1px solid ${tokens.border}`,
    borderRadius: 12,
    overflow: 'hidden',
    shadow: '0 6px 18px rgba(0, 0, 0, 0.54)',
    children: [
      Row({
        width: '100%',
        gap: 12,
        paddingTop: 12,
        paddingLeft: 8,
        paddingRight: 4,
        paddingBottom: 12,
        alignItems: 'center',
        cursor: 'pointer',
        onPress: () => goTo('/reproduciendo'),
        children: [
          coverSlot,
          Column({ flex: 1, gap: 4, children: [title, artist] }),
          playButton,
          iconButton('skip_next', t('playNext'), (event) => {
            event?.stopPropagation?. ();
            player.next();
          }),
        ],
      }),
      progress,
    ],
  });

  const bar = Container({
    width: '100%',
    paddingLeft: 8,
    paddingRight: 8,
    paddingBottom: 12,
    visible: false,
    children: [card],
  });

  const paint = (state) => {
    bar.update({ visible: Boolean(state.current) });
    if (!state.current) {
      lastTrackId = null;
      return;
    }
    if (state.current.id !== lastTrackId) {
      lastTrackId = state.current.id;
      coverSlot.update({ children: [coverArt(state.current, 44, 10)] });
      title.update({ text: state.current.title });
      artist.update({ text: artistLabel(state.current.artist) });
    }
    if (state.playing !== lastPlaying) {
      lastPlaying = state.playing;
      playButton.update({
        children: [Icon({ name: state.playing ? 'pause' : 'play_arrow', size: 24, color: tokens.text })],
      });
      playButton.setAttribute('aria-label', state.playing ? t('playPause') : t('commonPlay'));
    }
    const percent = state.duration ? Math.min(100, (state.time / state.duration) * 100) : 0;
    progress.update({ value: percent });
  };

  const unsubscribe = player.subscribe(paint);
  paint(player.get());
  bar.onUnmount(() => unsubscribe());
  return bar;
};
