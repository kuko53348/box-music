// screens/lyrics.js — the lyric screen of the Android app: the playing track in
// the header, the lines large and dim with the one being sung in white, the
// LRCLIB credit, and the transport bar. Karaoke is the same lines, bigger.
import { Container, Row, Column, Text, Icon, ProgressBar, goTo, goBack, replace } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { leaveScreen } from '../core/navigation.js';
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
      iconButton(karaoke ? 'close' : 'arrow_back', t('commonClose'), onClose || (() => leaveScreen())),
      coverArt(track, 40, 8),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: cleanTitle(track.title), size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
          Text({ text: artistLabel(track.artist), size: 12, color: tokens.textDim, lineClamp: 1 }),
        ],
      }),
      iconButton(karaoke ? 'lyrics' : 'mic_external_on', karaoke ? t('lyricsTitle') : t('karaokeMode'), () => (karaoke ? replace('/letra') : replace('/karaoke')), { color: tokens.text }),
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
      emptyState('lyrics', t('karaokeNothingPlaying'), t('lyricsNoSong'), iconButton('arrow_back', t('commonClose'), () => leaveScreen())),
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

/** Index of the line being sung at `time` seconds, -1 before the first. */
const activeLine = (lines, time) => {
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].time <= time) active = i;
    else break;
  }
  return active;
};

const nextTextLine = (lines, from) => {
  for (let i = from + 1; i < lines.length; i += 1) if (lines[i].text.trim()) return i;
  return -1;
};

/** Share of the line already sung: ~11 letters per second, never past the next line. */
const sungProgress = (lines, index, time) => {
  const start = lines[index].time;
  const next = index + 1 < lines.length ? lines[index + 1].time : start + 6;
  const sung = 0.5 + lines[index].text.length * 0.09;
  const span = Math.min(next - start, sung);
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (time - start) / span));
};

/**
 * The karaoke stage of the Android app: one big line filling left to right as
 * it is sung, the next line below, and 3-2-1 dots before a line starts.
 */
const karaokeStage = (track, onTap) => {
  const dots = Array.from({ length: 3 }, () => Container({ width: 16, height: 16, borderRadius: 999, bgColor: tokens.accentSoft }));
  // The sung part is painted word by word instead of as one gradient over the
  // whole paragraph: a line that wraps would otherwise light both rows at once,
  // because a single gradient spans the element box, not each visual line.
  // A block box with inline word spans wraps like real text (Container has no
  // flexWrap), and each span fills on its own share of the line.
  const current = Container({
    width: '100%',
    display: 'block',
    textAlign: 'center',
  });
  let wordSpans = [];
  let wordLine = null;
  let singleKey = null;
  const wordGradient = (percent) => `linear-gradient(90deg, ${tokens.white} ${percent}%, ${tokens.textDim} ${percent}%)`;

  /** One Text per word, so a wrapped line fills in reading order. */
  const showLine = (line) => {
    singleKey = null;
    wordLine = line.text;
    wordSpans = [];
    const children = [];
    // Word timing when the lyrics carry it; otherwise the words are split here
    // and the fill is estimated from the line's character count.
    const words = Array.isArray(line.words) && line.words.length
      ? line.words.map((word) => ({ text: word.text, from: word.start, to: word.end }))
      : line.text.split(/\s+/).filter(Boolean).map((part, i, all) => ({ text: `${part}${i < all.length - 1 ? ' ' : ''}`, from: null, to: null }));
    let at = 0;
    for (const word of words) {
      const el = Text({
        text: word.text,
        size: 40,
        weight: '800',
        lineHeight: 1.15,
        letterSpacing: -0.3,
        color: tokens.text,
        // The ink is transparent: the clipped background is what the reader sees.
        backgroundClip: 'text',
        textFillColor: 'transparent',
        bgImage: wordGradient(0),
      });
      const length = word.text.trim().length;
      wordSpans.push({ el, start: at, end: at + length, from: word.from, to: word.to });
      children.push(el);
      at += length + 1;
    }
    current.update({ children });
  };

  const fillLine = (time, percent) => {
    const sung = (percent / 100) * Math.max(1, wordLine ? wordLine.length : 1);
    for (const word of wordSpans) {
      const local = word.from != null && word.to != null && word.to > word.from
        ? (time - word.from) / (word.to - word.from)
        : (sung - word.start) / Math.max(1, word.end - word.start);
      word.el.update({ bgImage: wordGradient(Math.round(Math.max(0, Math.min(1, local)) * 100)) });
    }
  };

  const showSingle = (text, size, color) => {
    const key = `${size}:${color}:${text}`;
    if (key === singleKey) return;
    singleKey = key;
    wordSpans = [];
    wordLine = null;
    current.update({ children: [Text({ text, size, weight: '800', lineHeight: 1.15, color, align: 'center' })] });
  };
  const next = Text({ text: '', size: 24, weight: '700', color: tokens.textDim, align: 'center', lineHeight: 1.2, lineClamp: 3 });

  // The blurred artwork backdrop of the Android screen: the cover as a
  // background layer under a scrim, so the white line stays readable.
  const stage = Container({
    width: '100%',
    flex: 1,
    bgImage: track.thumbnail || undefined,
    bgSize: 'cover',
    bgPosition: 'center',
    bgBlur: 40,
    children: [
      Container({
        width: '100%',
        height: '100%',
        bgColor: tokens.scrim,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
        paddingLeft: 24,
        paddingRight: 24,
        cursor: 'pointer',
        onPress: onTap,
        children: [Row({ gap: 16, height: 16, justifyContent: 'center', children: dots }), current, next],
      }),
    ],
  });

  let data = null;
  // The <audio> element reports its position ~4 times per second, which made
  // the fill jump in quarter-second steps. A local clock interpolates between
  // those events (snapshot + elapsed time while playing) and a rAF loop paints
  // it, so the line follows the song smoothly like the Android PlaybackClock.
  let clock = { time: 0, at: 0, playing: false };
  const now = () => clock.time + (clock.playing ? (performance.now() - clock.at) / 1000 : 0);
  const sync = () => {
    const state = player.get();
    clock = { time: state.time, at: performance.now(), playing: Boolean(state.playing) && !state.loading };
  };
  let lastPaintAt = 0;
  let lastPercent = -1;
  let lastIndex = -1;
  const paint = (force = false) => {
    if (!data) return;
    if (data.status !== 'synced') {
      dots.forEach((dot) => dot.update({ bgColor: tokens.accentSoft }));
      showSingle(
        data.status === 'plain' ? data.plain : data.status === 'instrumental' ? t('lyricsInstrumental') : t('lyricsNone'),
        24,
        tokens.textDim,
      );
      next.update({ text: '' });
      return;
    }
    const lines = data.lines;
    const time = now() + 0.15;
    const index = activeLine(lines, time);
    const line = index >= 0 ? lines[index] : null;
    const nextIndex = nextTextLine(lines, index);
    const following = nextIndex >= 0 ? lines[nextIndex] : null;
    const singing = Boolean(line && line.text.trim());
    if (singing) {
      const percent = Math.round(sungProgress(lines, index, time) * 100);
      if (force || index !== lastIndex || percent !== lastPercent) {
        if (index !== lastIndex || wordLine !== line.text) showLine(line);
        lastIndex = index;
        lastPercent = percent;
        fillLine(time, percent);
      }
    } else {
      lastPercent = -1;
      lastIndex = -1;
      showSingle('♪', 40, tokens.accent);
    }
    next.update({ text: following ? following.text : '' });
    let left = 0;
    if (!singing && following) {
      const remaining = following.time - time;
      if (remaining <= 3 && remaining > 0) left = Math.min(3, Math.max(1, Math.ceil(remaining)));
    }
    dots.forEach((dot, k) => dot.update({ bgColor: k < left ? tokens.accent : tokens.accentSoft }));
  };

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const stamp = performance.now();
    if (stamp - lastPaintAt < 100) return;
    lastPaintAt = stamp;
    paint();
  };

  lyricsFor(track).then((result) => {
    data = result;
    paint(true);
  });
  const unsubscribe = player.subscribe(() => {
    sync();
    paint(true);
  });
  stage.onMount(() => {
    sync();
    raf = requestAnimationFrame(loop);
  });
  stage.onUnmount(() => {
    cancelAnimationFrame(raf);
    unsubscribe();
  });
  return stage;
};

export const KaraokeScreen = () => {
  const track = player.get().current;
  if (!track) return noSong();
  const top = Container({ width: '100%', children: [headerBar(track, { karaoke: true, onClose: () => replace('/letra') })] });
  const bottom = Container({ width: '100%', children: [transport()] });
  let hideTimer = null;
  const hide = () => {
    top.update({ visible: false });
    bottom.update({ visible: false });
  };
  const schedule = () => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 4000);
  };
  // Tap the stage to bring the chrome back (or send it away now); it fades
  // out on its own after 4 s, like the Android screen.
  const toggle = () => {
    if (top.style.display !== 'none') {
      clearTimeout(hideTimer);
      hide();
    } else {
      top.update({ visible: true });
      bottom.update({ visible: true });
      schedule();
    }
  };
  const screen = Column({
    width: '100%',
    height: '100%',
    bgColor: tokens.background,
    children: [top, karaokeStage(track, toggle), bottom],
  });
  schedule();
  screen.onUnmount(() => clearTimeout(hideTimer));
  return screen;
};
