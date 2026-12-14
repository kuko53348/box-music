// screens/nowPlaying.js — the full player: artwork, title, seek bar, the five
// transport controls and the four actions under them. A radio station gets the
// live variant (no seek bar, station info). The queue and the sleep timer are
// sheets over this screen.
import { Container, Row, Column, Text, Icon, Slider, BottomSheet, Waveform, goTo, goBack, replace, Video } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { leaveScreen } from '../core/navigation.js';
import { formatDuration, artistLabel, cleanTitle } from '../core/format.js';
import { library } from '../data/library.js';
import { radioPlace } from '../data/radio.js';
import { downloads } from '../data/downloads.js';
import { localFiles } from '../data/local.js';
import { player } from '../data/player.js';
import { settings } from '../core/prefs.js';
import { coverArt, iconButton, emptyState, primaryButton, toast } from '../ui/components.js';
import { addToPlaylistSheet } from '../ui/sheets.js';
import { trackMenu } from '../ui/trackMenu.js';

// Waveform peaks, decoded once per file and kept for the session: decoding
// is the expensive half, drawing the strip is not. Only files on this device
// (imported or downloaded) are decoded — a stream is never fetched twice.
const peaksCache = new Map();
const peaksLoading = new Set();

const decodePeaks = async(url) => {
  const context = new AudioContext({ sampleRate: 44100 });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`peaks fetch ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const channel0 = buffer.getChannelData(0);
    const channel1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const bars = 56;
    const per = Math.max(1, Math.floor(channel0.length / bars));
    const peaks = [];
    let max = 0;
    for (let bar = 0; bar < bars; bar += 1) {
      let peak = 0;
      const end = Math.min(channel0.length, (bar + 1) * per);
      for (let i = bar * per; i < end; i += 1) {
        const value = Math.max(Math.abs(channel0[i]), channel1 ? Math.abs(channel1[i]) : 0);
        if (value > peak) peak = value;
      }
      peaks.push(peak);
      if (peak > max) max = peak;
    }
    return max > 0 ? peaks.map((peak) => peak / max) : peaks;
  } finally {
    context.close().catch (() => {});
  }
};

const ownedUrlFor = async(track) => {
  if (track.source === 'local' || String(track.id).startsWith('local:') || String(track.id).startsWith('device:')) {
    return localFiles.urlFor(track.localUri || track.id);
  }
  if (downloads.isDownloaded(track.id)) return downloads.urlFor(track);
  return null;
};

const round = (icon, label, onPress, options = {}) => {
  const { size = 48, bg = 'transparent', color = tokens.text, iconSize = 28 } = options;
  return Container({
    width: size,
    height: size,
    minWidth: size,
    borderRadius: 999,
    bgColor: bg,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': label,
    onPress,
    children: [Icon({ name: icon, size: iconSize, color })],
  });
};

const sleepSheet = () => {
  const state = player.get();
  const options = [
    { minutes: 5 },
    { minutes: 15 },
    { minutes: 30 },
    { minutes: 60 },
  ];
  const row = (icon, label, onPress, active) =>
    Row({
      width: '100%',
      gap: 12,
      padding: 16,
      alignItems: 'center',
      cursor: 'pointer',
      onPress,
      children: [
        Icon({ name: icon, size: 22, color: active ? tokens.accent : tokens.textDim }),
        Text({ text: label, size: 16, color: active ? tokens.accent : tokens.text, flex: 1 }),
        active ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
      ].filter(Boolean),
    });
  const sheet = BottomSheet({
    title: t('sleepTitle'),
    backgroundColor: tokens.surface,
    content: Column({
      width: '100%',
      children: [
        Text({ text: t('sleepSubtitle'), size: 12, color: tokens.textDim, paddingLeft: 16, paddingRight: 16, paddingBottom: 8, lineHeight: 1.4 }),
        ...options.map((option) =>
          row(
            'schedule',
            t('sleepMinutes', { count: option.minutes }),
            () => {
              player.setSleep(option.minutes);
              toast(t('sleepPausesIn', { minutes: option.minutes }), 'success');
              sheet.close();
            },
            state.sleepUntil > 0 && Math.round((state.sleepUntil - Date.now()) / 60000) === option.minutes,
          ),
        ),
        row(
          'music_note',
          t('sleepEndOfTrack'),
          () => {
            player.setSleepEnd();
            toast(t('sleepPausesAtEnd'), 'success');
            sheet.close();
          },
          state.sleepAtEnd,
        ),
        state.sleepUntil || state.sleepAtEnd
          ? row('timer_off', t('sleepTurnOff'), () => {
              player.clearSleep();
              toast(t('sleepOff'), 'normal');
              sheet.close();
            }, false)
          : null,
      ].filter(Boolean),
    }),
  });
  sheet.open();
  return sheet;
};

const queueSheet = (paintAll) => {
  const state = player.get();
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({
    title: t('queueTitle'),
    backgroundColor: tokens.surface,
    content: host,
  });
  const paint = () => {
    const current = player.get();
    host.update({
      children: current.queue.map((track, index) =>
        Row({
          width: '100%',
          gap: 12,
          paddingTop: 8,
          paddingBottom: 8,
          paddingLeft: 16,
          paddingRight: 8,
          alignItems: 'center',
          bgColor: index === current.index ? tokens.accentSoft : 'transparent',
          cursor: 'pointer',
          onPress: () => player.playIndex(index),
          children: [
            coverArt(track, 40, 8),
            Column({
              flex: 1,
              gap: 4,
              children: [
                Text({ text: cleanTitle(track.title), size: 16, weight: '600', color: index === current.index ? tokens.accent : tokens.text, lineClamp: 1 }),
                Text({ text: artistLabel(track.artist), size: 12, color: tokens.textDim, lineClamp: 1 }),
              ],
            }),
            iconButton('close', t('playlistRemoveGenre'), () => {
              player.removeFromQueue(index);
              paint();
              paintAll();
            }),
          ],
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

export const NowPlayingScreen = () => {
  const state = player.get();
  const track = state.current;

  if (!track) {
    // Nothing playing: say it, and give the two doors every other screen
    // opens with instead of a dead end with one back arrow.
    const empty = Column({
      width: '100%',
      maxWidth: 640,
      height: '100%',
      alignSelf: 'center',
      children: [
        Row({
          width: '100%',
          paddingLeft: 8,
          paddingRight: 8,
          children: [round('arrow_back', t('commonClose'), () => goTo('/'), { color: tokens.text, size: 40 })],
        }),
        Container({
          width: '100%',
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          children: [
            emptyState(
              'music_note',
              t('karaokeNothingPlaying'),
              t('searchEmptyTitle'),
              Row({
                gap: 12,
                justifyContent: 'center',
                children: [
                  primaryButton(t('shellSearch'), () => goTo('/buscar'), { icon: 'search' }),
                  primaryButton(t('shellRadio'), () => goTo('/radio'), { icon: 'radio', variant: 'outlined' }),
                ],
              }),
            ),
          ],
        }),
      ],
    });
    // If playback starts while this is on screen, show the real player.
    const unsubscribe = player.subscribe((next) => {
      if (next.current) replace('/reproduciendo');
    });
    empty.onUnmount(() => unsubscribe());
    return empty;
  }

  const radio = track.source === 'radio';
  let dragging = null;
  let waveform = null;
  let waveformFor = null;
  let slider = null;
  let sliderFor = null;
  // Peaks for the waveform strip: an array when ready, null when decoding
  // failed (the plain slider stays), undefined while pending or not owned.
  const ensurePeaks = (current) => {
    const key = `${current.id}:${current.localUri || ''}`;
    if (peaksCache.has(key)) return peaksCache.get(key);
    if (peaksLoading.has(key)) return undefined;
    peaksLoading.add(key);
    (async() => {
      try {
        const url = await ownedUrlFor(current);
        if (!url) return; // A stream: no peaks, and nothing to cache.
        const peaks = await decodePeaks(url);
        peaksCache.set(key, peaks);
        if (player.get().current?.id === current.id) paint();
      } catch {
        peaksCache.set(key, null);
        if (player.get().current?.id === current.id) paint();
      } finally {
        peaksLoading.delete (key);
      }
    })();
    return undefined;
  };
  // Audio (the app's own player) or video (YouTube's embed): the two ways to
  // hear the same track. The embed needs no extractor, so it also becomes the
  // answer when the stream cannot be resolved.
  let embedOn = false;
  // Read live on every paint: "Solo música" can be flipped in Settings while
  // this screen already exists, and it must take the video away at once.
  const canEmbed = () => !radio && !settings.get().audioOnly && /^[A-Za-z0-9_-]{11}$/.test(String(track.id));

  const kindLabel = Text({ text: radio ? t('radioLive').toUpperCase() : t('playNowPlayingUpper'), size: 12, weight: '700', letterSpacing: 1.4, color: tokens.textDim, align: 'center', flex: 1 });
  // flex: 1 and centered: the artwork owns the free height, like the
  // Expanded(Center(artwork)) of the Android screen, so the controls sit on
  // the bottom edge instead of everything hugging the top.
  const coverHost = Container({ width: '100%', flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 8 });
  const title = Text({ text: cleanTitle(track.title), size: 24, weight: '700', color: tokens.text, lineClamp: 2, flex: 1 });
  const subtitle = Text({
    text: radio ? radioPlace(track.station) : artistLabel(track.artist),
    size: 16,
    color: tokens.textDim,
    lineClamp: 2,
  });
  const timeNow = Text({ text: '0:00', size: 12, color: tokens.textFaint });
  const timeTotal = Text({ text: formatDuration(track.duration || 0), size: 12, color: tokens.textFaint });
  const sliderHost = Container({ width: '100%', height: 32 });

  const likePaint = (button) => {
    const liked = radio ? library.isStationFavorite(track.station?.uuid) : library.isLiked(track.id);
    button.update({ children: [Icon({ name: liked ? 'favorite' : 'favorite_border', size: 26, color: liked ? tokens.like : tokens.textDim })] });
  };

  const like = Container({
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('playerLike'),
    onPress: () => {
      if (radio) library.toggleStation(track.station);
      else library.toggleLike(track);
      likePaint(like);
    },
    children: [Icon({ name: 'favorite_border', size: 26, color: tokens.textDim })],
  });

  const shuffle = round('shuffle', t('commonShuffle'), () => {
    const on = player.toggleShuffle();
    shuffle.update({ children: [Icon({ name: 'shuffle', size: 26, color: on ? tokens.accent : tokens.textDim })] });
  }, { color: tokens.textDim });

  const playButton = round('pause', t('playPause'), () => {
    const snap = player.get();
    // After a failed resolve, play retries it (fresh stream URL) instead of
    // toggling an element that has nothing loaded.
    if (snap.error && snap.current) player.playIndex(snap.index);
    else player.toggle();
  }, { size: 76, bg: tokens.text, color: tokens.background, iconSize: 34 });

  const repeat = round('repeat', 'repeat', () => {
    const mode = player.cycleRepeat();
    repeat.update({ children: [Icon({ name: mode === 'one' ? 'repeat_one' : 'repeat', size: 26, color: mode === 'off' ? tokens.textDim : tokens.accent })] });
  }, { color: tokens.textDim });

  const sleepButton = round('bedtime', t('sleepTitle'), () => sleepSheet(), { color: tokens.textDim, size: 40, iconSize: 22 });
  const queueButton = round('queue_music', t('queueTitle'), () => queueSheet(() => {}), { color: tokens.textDim, size: 40, iconSize: 22 });

  const downloadLabel = Text({ text: '', size: 12, color: tokens.textDim, align: 'center' });
  const downloadIcon = Icon({ name: 'download', size: 22, color: tokens.textDim });
  const downloadButton = Column({
    gap: 4,
    width: 72,
    alignItems: 'center',
    cursor: 'pointer',
    onPress: () => {
      if (downloads.isDownloaded(track.id)) {
        downloads.remove(track).then(() => paint());
        return;
      }
      const task = downloads.task(track.id);
      if (task) {
        downloads.cancel(track.id);
        paint();
        return;
      }
      downloads.start(track).then((started) => {
        if (started) toast(t('trackDownloading', { title: track.title }), 'success');
        paint();
      });
    },
    children: [downloadIcon, downloadLabel],
  });

  const action = (icon, label, onPress) =>
    Column({
      gap: 4,
      width: 72,
      alignItems: 'center',
      cursor: 'pointer',
      onPress,
      children: [Icon({ name: icon, size: 22, color: tokens.textDim }), Text({ text: label, size: 12, color: tokens.textDim, align: 'center', lineClamp: 1 })],
    });

  const actions = Row({
    width: '100%',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: 16,
    children: [
      radio ? action('favorite', t('radioFavorites'), () => {
        library.toggleStation(track.station);
        likePaint(like);
      }) : downloadButton,
      action('playlist_add', t('trackAddToPlaylist'), () => addToPlaylistSheet(track)),
      action('lyrics', t('lyricsTitle'), () => goTo('/letra')),
      action('more_horiz', t('trackMoreOptions'), () => trackMenu(track)),
    ],
  });

  const paint = () => {
    const snapshot = player.get();
    const current = snapshot.current;
    if (!current) return;
    if (current.id !== track.id) {
      // Remount for the new track without pushing the same route again:
      // goTo() would stack one '/reproduciendo' per skip, and the back
      // arrow would spend one tap per duplicate before leaving the player
      // (with the tabs hidden all the while).
      replace('/reproduciendo');
      return;
    }
    const total = Math.max(1, snapshot.duration || current.duration || 0);
    const position = dragging ?? snapshot.time;
    title.update({ text: cleanTitle(current.title) });
    subtitle.update(snapshot.error && !embedOn
      ? { text: t('playerStreamError'), color: tokens.warning }
      : { text: radio ? radioPlace(current.station) : artistLabel(current.artist), color: tokens.textDim });
    timeNow.update({ text: formatDuration(Math.round(position)) });
    timeTotal.update({ text: formatDuration(Math.round(total)) });
    if (!radio) {
      const peaks = ensurePeaks(current);
      if (peaks) {
        // The waveform replaces the slider once the peaks are decoded; a
        // progress-only update repaints just the bars that changed colour.
        if (!waveform || waveformFor !== current.id) {
          waveform = Waveform({
            peaks,
            progress: Math.min(1, position / total),
            height: 56,
            gap: 4,
            radius: 3,
            color: tokens.textFaint,
            playedColor: tokens.accent,
            label: cleanTitle(current.title),
            onSeek: (fraction) => {
              const snap = player.get();
              const duration = snap.duration || current.duration || 0;
              if (duration > 0) player.seek(fraction * duration);
            },
          });
          waveformFor = current.id;
          slider = null;
          sliderFor = null;
          sliderHost.update({ height: 56, children: [waveform] });
        } else {
          waveform.update({ progress: Math.min(1, position / total) });
        }
      } else {
        waveform = null;
        waveformFor = null;
        // One Slider per track, created once and only updated after that:
        // rebuilding it on every paint (each timeupdate emit) replaced the
        // element mid-drag, so onChangeEnd never fired and the seek was
        // never applied — the thumb froze where the finger let go while the
        // song kept playing from the old place.
        if (!slider || sliderFor !== current.id) {
          slider = Slider({
            value: Math.min(100, (position / total) * 100),
            min: 0,
            max: 100,
            step: 0.1,
            width: '100%',
            color: tokens.accent,
            trackColor: tokens.surface3,
            thumbColor: tokens.white,
            thumbSize: 12,
            onChanged: (value) => {
              const snap = player.get();
              const dur = snap.duration || current.duration || 0;
              if (!dur) return;
              const pos = (value / 100) * dur;
              // Programmatic echo guard: paint() calls slider.update({value})
              // with the playback position, and the widget answers onChanged
              // for that too. Treating the echo as a user drag left `dragging`
              // stuck on the seek point forever (label/slider frozen while
              // the audio played on). A real gesture moves away from the
              // current position; the echo lands exactly on it.
              if (Math.abs(pos - snap.time) < 1.5) return;
              dragging = pos;
              timeNow.update({ text: formatDuration(Math.round(dragging)) });
            },
            onChangeEnd: (value) => {
              const snap = player.get();
              const dur = snap.duration || current.duration || 0;
              if (dur) player.seek((value / 100) * dur);
              dragging = null;
            },
          });
          sliderFor = current.id;
          sliderHost.update({ height: 32, children: [slider] });
        } else if (dragging === null) {
          slider.update({ value: Math.min(100, (position / total) * 100) });
        }
      }
    }
    playButton.update({ children: [Icon({ name: snapshot.playing ? 'pause' : 'play_arrow', size: 34, color: tokens.background })] });
    shuffle.update({ children: [Icon({ name: 'shuffle', size: 26, color: snapshot.shuffle ? tokens.accent : tokens.textDim })] });
    repeat.update({ children: [Icon({ name: snapshot.repeat === 'one' ? 'repeat_one' : 'repeat', size: 26, color: snapshot.repeat === 'off' ? tokens.textDim : tokens.accent })] });
    likePaint(like);
    if (embedOn && !canEmbed()) {
      embedOn = false;
      paintCover();
    }
    if (videoButton) videoButton.update({ display: canEmbed() ? 'flex' : 'none' });
    // A stream that could not be resolved stays audio-only: the error is
    // shown under the title and the play button retries it. Video is only
    // ever entered from the video button — never on its own.
    seekBlock.update({ display: embedOn ? 'none' : 'flex' });
    transport.update({ display: embedOn ? 'none' : 'flex' });
    const saved = downloads.isDownloaded(current.id);
    const task = downloads.task(current.id);
    downloadLabel.update({
      text: task ? (task.status === 'queued' ? t('dlQueued') : t('dlProgress', { percent: task.progress })) : saved ? t('trackDownloaded') : t('trackDownload'),
      color: saved ? tokens.accent : tokens.textDim,
    });
    downloadIcon.update({ name: saved ? 'check_circle' : task ? 'downloading' : 'download', color: saved ? tokens.accent : tokens.textDim });
  };

  // The box takes its square from the height the flex area leaves (capped),
  // never from a fixed number: at 320×568 a 296 square overlapped the top bar.
  const coverBox = Container({
    height: '100%',
    maxHeight: 340,
    aspectRatio: '1 / 1',
    borderRadius: 12,
    overflow: 'hidden',
    shadow: '0 18px 40px rgba(0, 0, 0, 0.55)',
    children: [coverArt(track, 296, 12, { fluid: true })],
  });

  // Video is always YouTube's own player: there is no audio-only embed, so the
  // "selection" is between the app's audio player and this video, not between
  // an audio and a video stream.
  const paintCover = () => {
    if (embedOn) {
      coverHost.update({
        children: [
          Container({
            width: '100%',
            maxWidth: 560,
            borderRadius: 12,
            overflow: 'hidden',
            children: [Video({ src: `https://www.youtube.com/watch?v=${track.id}` })],
          }),
        ],
      });
      return;
    }
    coverHost.update({ children: [coverBox] });
  };

  const seekBlock = Column({
    width: '100%',
    gap: 12,
    children: [
      radio ? null : sliderHost,
      radio
        ? Row({ width: '100%', gap: 8, alignItems: 'center', children: [Icon({ name: 'sensors', size: 16, color: tokens.accent }), Text({ text: t('radioPlaying'), size: 12, color: tokens.accent })] })
        : Row({ width: '100%', justifyContent: 'space-between', children: [timeNow, timeTotal] }),
    ].filter(Boolean),
  });

  const transport = Row({
    width: '100%',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 16,
    children: [shuffle, round('skip_previous', t('playPrevious'), () => player.prev(), { color: tokens.text, size: 56, iconSize: 30 }), playButton, round('skip_next', t('playNext'), () => player.next(), { color: tokens.text, size: 56, iconSize: 30 }), repeat],
  });

  // The other way to hear this track: YouTube's own video player (no extractor,
  // no download). Only for a real 11-character YouTube id.
  // Always built; paint() hides it while "Solo música" (or a non-YouTube
  // track) forbids the embed, so flipping that setting works both ways.
  const videoButton = round('smart_display', 'YouTube', () => {
    embedOn = !embedOn;
    if (embedOn) player.pause();
    paintCover();
    paint();
  }, { color: embedOn ? tokens.accent : tokens.textDim, size: 40, iconSize: 22 });

  paintCover();
  paint();
  const unsubscribe = player.subscribe(paint);
  const host = Column({
    width: '100%',
    maxWidth: 640,
    height: '100%',
    alignSelf: 'center',
    paddingTop: 8,
    paddingBottom: 32,
    gap: 16,
    children: [
      Row({
        width: '100%',
        gap: 4,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'center',
        children: [
          round('keyboard_arrow_down', t('commonClose'), () => leaveScreen(), { color: tokens.text, size: 40 }),
          kindLabel,
          videoButton,
          sleepButton,
          queueButton,
        ],
      }),
      coverHost,
      Container({
        width: '100%',
        gap: 12,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          Row({
            width: '100%',
            gap: 8,
            alignItems: 'flex-start',
            children: [Column({ flex: 1, gap: 4, children: [title, subtitle] }), like],
          }),
          seekBlock,
        ].filter(Boolean),
      }),
      transport,
      actions,
    ],
  });
  host.onUnmount(() => unsubscribe());
  return host;
};
