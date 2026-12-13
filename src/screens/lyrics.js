// screens/lyrics.js — the lyric screen of the Android app: the playing track in
// the header, the lines large and dim with the one being sung in white, the
// LRCLIB credit, and the transport bar. Karaoke is the same lines, bigger.
import { Container, Row, Column, Text, Icon, ProgressBar, goTo, goBack } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { artistLabel, cleanTitle } from '../core/format.js';
import { player } from '../data/player.js';
import { lyricsFor } from '../data/lyrics.js';
import { coverArt, iconButton, emptyState } from '../ui/components.js';
import { trackMenu } from '../ui/trackMenu.js';

const headerBar = (track, options = {}) => {
  const { onClose, karaoke = false } = options;
  return Row({
    width: '100%',
    gap: 12,
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 8,
    paddingRight: 8,
    alignItems: 'center',
    bgColor: tokens.surface,
    borderBottom: `1px solid ${tokens.border}`,
    children: [
      iconButton(karaoke ? 'close' : 'arrow_back', t('commonClose'), onClose || (() => goBack())),
      coverArt(track, 40, 8),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: cleanTitle(track.title), size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
          Text({ text: artistLabel(track.artist), size: 12, color: tokens.textDim, lineClamp: 1 }),
        ],
      }),
      iconButton(karaoke ? 'lyrics' : 'mic_external_on', karaoke ? t('lyricsTitle') : t('karaokeMode'), () => (karaoke ? goTo('/letra') : goTo('/karaoke')), { color: tokens.text }),
      iconButton('more_vert', t('trackMoreOptions'), () => trackMenu(track)),
    ],
  });
};

const transport = () => {
  const progress = ProgressBar({ value: 0, max: 100, height: 2, color: tokens.accent, backgroundColor: tokens.surface3, borderRadius: 0, width: '100%' });
  const playButton = Container({
    width: 56,
    height: 56,
    borderRadius: 999,
    bgColor: tokens.text,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('playPause'),
    onPress: () => player.toggle(),
    children: [Icon({ name: 'pause', size: 30, color: tokens.background })],
  });
  const bar = Column({
    width: '100%',
    bgColor: tokens.surface,
    borderTop: `1px solid ${tokens.border}`,
    children: [
      progress,
      Row({
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 24,
        paddingTop: 8,
        paddingBottom: 8,
        children: [
          iconButton('skip_previous', t('playPrevious'), () => player.prev(), { color: tokens.text, size: 28 }),
          playButton,
          iconButton('skip_next', t('playNext'), () => player.next(), { color: tokens.text, size: 28 }),
        ],
      }),
    ],
  });
  const paint = (state) => {
    if (state.duration) progress.update({ value: Math.min(100, (state.time / state.duration) * 100) });
    playButton.update({ children: [Icon({ name: state.playing ? 'pause' : 'play_arrow', size: 30, color: tokens.background })] });
  };
  paint(player.get());
  const unsubscribe = player.subscribe(paint);
  bar.onUnmount(() => unsubscribe());
  return bar;
};

const noSong = () =>
  Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    children: [
      emptyState('lyrics', t('karaokeNothingPlaying'), t('lyricsNoSong'), iconButton('arrow_back', t('commonClose'), () => goBack())),
    ],
  });

const lyricsBody = (track, options = {}) => {
  const { karaoke = false } = options;
  const host = Column({
    width: '100%',
    maxWidth: karaoke ? 720 : 640,
    alignSelf: 'center',
    paddingTop: karaoke ? 24 : 16,
    paddingBottom: 24,
    paddingLeft: 16,
    paddingRight: 16,
    gap: karaoke ? 24 : 18,
  });

  const lineWidgets = [];
  let data = null;
  let lastActive = -1;
  // Timestamp of the last gesture that scrolled the list by hand: the Android
  // app waits 4 s before following the song again, so reading ahead stays put.
  let userScrolledAt = 0;

  const paintActive = () => {
    if (!data || data.status !== 'synced') return;
    const time = player.get().time + 0.15;
    let active = -1;
    for (let i = 0; i < data.lines.length; i += 1) {
      if (data.lines[i].time <= time) active = i;
      else break;
    }
    lineWidgets.forEach((line, index) => {
      line.update({
        color: index === active ? tokens.white : tokens.textDim,
        weight: index === active ? '700' : '600',
      });
    });
    if (active === lastActive) return;
    lastActive = active;
    if (Date.now() - userScrolledAt < 4000) return;
    // Follow the sung line: keep it ~38% from the top of the scroller, the
    // same spot the Android app keeps visible (Scrollable.ensureVisible .38).
    const line = lineWidgets[active];
    const scroller = host.parentElement;
    if (!line || !scroller || !line.isConnected) return;
    const scrollerRect = scroller.getBoundingClientRect();
    const lineRect = line.getBoundingClientRect();
    const top = scroller.scrollTop + (lineRect.top - scrollerRect.top) - scroller.clientHeight * 0.38 + lineRect.height / 2;
    scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  };

  host.onMount(() => {
    // Wheel and touch are the person; `scroll` also fires for the smooth
    // follow above, and listening to it would freeze the follow for 4 s.
    const scroller = host.parentElement;
    if (!scroller) return;
    const markUserScroll = () => {
      userScrolledAt = Date.now();
    };
    scroller.addEventListener('wheel', markUserScroll, { passive: true });
    scroller.addEventListener('touchmove', markUserScroll, { passive: true });
    host.onUnmount(() => {
      scroller.removeEventListener('wheel', markUserScroll);
      scroller.removeEventListener('touchmove', markUserScroll);
    });
  });

  const paint = () => {
    // `children` takes widgets, one level deep: a branch that maps lines has to
    // be spread into the list, never handed over as an array of its own.
    lineWidgets.length = 0;
    lastActive = -1;
    let lines = [];
    if (data?.status === 'instrumental') {
      lines = [emptyState('music_note', t('lyricsInstrumental'), t('lyricsKindInstrumental'))];
    } else if (data?.status === 'none') {
      lines = [
        Row({
          width: '100%',
          justifyContent: 'center',
          children: [
            emptyState(
              'lyrics',
              t('lyricsNone'),
              t('lyricsUnavailable'),
              iconButton('refresh', t('lyricsFetchAgain'), () => load(true)),
            ),
          ],
        }),
      ];
    } else if (data?.status === 'plain') {
      lines = data.plain
        .split('\n')
        .filter((line) => line.trim())
        .map((line) =>
          Text({ text: line, size: karaoke ? 24 : 18, weight: '600', color: tokens.textDim, lineHeight: 1.4 }),
        );
    } else if (data?.status === 'synced') {
      lines = data.lines.map((line) => {
        const widget = Text({ text: line.text, size: karaoke ? 32 : 24, weight: '600', color: tokens.textDim, lineHeight: 1.3 });
        lineWidgets.push(widget);
        return widget;
      });
    }
    host.update({
      children: [
        ...lines,
        Text({ text: t('lyricsSource'), size: 12, color: tokens.textFaint, align: 'center', paddingTop: 16 }),
      ],
    });
    paintActive();
  };

  const load = async(refresh) => {
    host.update({
      children: [
        Row({
          width: '100%',
          justifyContent: 'center',
          gap: 8,
          padding: 24,
          children: [Icon({ name: 'progress_activity', size: 18, color: tokens.accent }), Text({ text: t('lyricsSearching'), size: 14, color: tokens.textDim })],
        }),
      ],
    });
    data = await lyricsFor(track, { refresh });
    lineWidgets.length = 0;
    paint();
  };

  load(false);
  const unsubscribe = player.subscribe(paintActive);
  host.onUnmount(() => unsubscribe());
  return host;
};

export const LyricsScreen = () => {
  const track = player.get().current;
  if (!track) return noSong();
  return Column({
    width: '100%',
    height: '100%',
    children: [
      headerBar(track),
      Container({ width: '100%', flex: 1, overflowY: 'auto', children: [lyricsBody(track)] }),
      transport(),
    ],
  });
};

export const KaraokeScreen = () => {
  const track = player.get().current;
  if (!track) return noSong();
  return Column({
    width: '100%',
    height: '100%',
    children: [
      headerBar(track, { karaoke: true, onClose: () => goTo('/letra') }),
      Container({ width: '100%', flex: 1, overflowY: 'auto', bgColor: tokens.background, children: [lyricsBody(track, { karaoke: true })] }),
    ],
  });
};
