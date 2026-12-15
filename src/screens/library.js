// screens/library.js — Tu biblioteca: the two gradient cards (Me gusta and
// Descargas), the rows into the phone, the history and the groups, then your
// playlists. The filter bar on top turns the hub into a plain song list.
import { Container, Row, Column, Text, Icon, Input, Button, FilePicker, goTo, useParams, getCurrentPath } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { countText, formatDuration, artistLabel } from '../core/format.js';
import { library, folderFromUri } from '../data/library.js';
import { downloads } from '../data/downloads.js';
import { localFiles } from '../data/local.js';
import { player } from '../data/player.js';
import {
  sectionTitle,
  trackTile,
  coverArt,
  coverGrid,
  emptyState,
  iconButton,
  linkRow,
  pill,
  toast,
} from '../ui/components.js';
import { trackMenu } from '../ui/trackMenu.js';

const SORTS = () => [
  { id: 'recent', label: t('filtSortRecent') },
  { id: 'name', label: t('filtSortName') },
  { id: 'artist', label: t('filtSortArtist') },
  { id: 'most', label: t('filtSortMostPlayed') },
];

const sortTracks = (tracks, sort) => {
  const list = [...tracks];
  if (sort === 'name') return list.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  if (sort === 'artist') return list.sort((a, b) => String(a.artist || '').localeCompare(String(b.artist || '')));
  if (sort === 'most') return list.sort((a, b) => library.plays(b.id) - library.plays(a.id));
  return list;
};

const playList = (tracks, index) => {
  if (tracks.length) player.playQueue(tracks, index, 'songs');
};

const rows = (tracks, options = {}) =>
  tracks.map((track, index) =>
    trackTile(track, {
      onPress: () => playList(tracks, index),
      onMenu: () => trackMenu(track, options),
      owned: library.isDownloaded(track.id) || track.source === 'local',
      subtitle: `${artistLabel(track.artist)}${track.album ? ` · ${track.album}` : ''}`,
    }),
  );

const bigTile = (title, subtitle, icon, gradient, onPress) =>
  Column({
    flex: 1,
    minHeight: 104,
    padding: 16,
    gap: 8,
    borderRadius: 12,
    gradient,
    cursor: 'pointer',
    onPress,
    justifyContent: 'space-between',
    children: [
      Icon({ name: icon, size: 26, color: tokens.white }),
      Column({
        gap: 4,
        children: [
          Text({ text: title, size: 16, weight: '700', color: tokens.white, lineClamp: 2 }),
          Text({ text: subtitle, size: 12, color: tokens.white, lineClamp: 1 }),
        ],
      }),
    ],
  });

const header = (title, action) =>
  Row({
    width: '100%',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 8,
    paddingTop: 16,
    alignItems: 'center',
    children: [Text({ text: title, size: 24, weight: '700', color: tokens.text, flex: 1 }), action || null].filter(Boolean),
  });

/* ── the hub ─────────────────────────────────────────────────────────────── */

export const LibraryScreen = () => {
  let query = '';
  let sort = 'recent';

  const bodyHost = Column({ width: '100%', gap: 4 });

  const filtered = () => {
    const text = query.trim().toLowerCase();
    const known = library.known();
    const found = known.filter((track) => !text || `${track.title} ${track.artist} ${track.album || ''}`.toLowerCase().includes(text));
    const list = sortTracks(found, sort);
    return Column({
      width: '100%',
      gap: 4,
      children: list.length
        ? [
            Text({ text: countText(list.length), size: 12, color: tokens.textFaint, paddingLeft: 16 }),
            ...rows(list),
          ]
        : [emptyState('search_off', t('filtNoResultsTitle'), t('filtNoResultsText'))],
    });
  };

  const paintHub = () => {
    const liked = library.get().likes;
    const saved = library.get().downloads;
    const pending = downloads.get().active;
    const locals = library.get().locals;
    const artists = library.groups('artist');
    const albums = library.groups('album');
    const genres = library.groups('genre');
    const playlists = library.get().playlists;

    bodyHost.update({
      children: [
        Container({
          width: '100%',
          gap: 8,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 8,
          children: [
            Row({
              width: '100%',
              gap: 8,
              children: [
                bigTile(t('collLiked'), countText(liked.length), 'favorite', 'linear-gradient(135deg, #F0457A 0%, #7C3AED 100%)', () => goTo('/biblioteca/megusta')),
                bigTile(
                  t('dlTitle'),
                  pending > 0 ? t('libDownloadingCount', { count: pending }) : countText(saved.length),
                  pending > 0 ? 'progress_activity' : 'download',
                  'linear-gradient(135deg, #1B6FB5 0%, #22A6F2 100%)',
                  () => goTo('/biblioteca/descargas'),
                ),
              ],
            }),
          ],
        }),
        linkRow('smartphone', t('libLocalTitle'), () => goTo('/biblioteca/celular'), String(locals.length)),
        linkRow('history', t('histTitle'), () => goTo('/biblioteca/historial')),
        linkRow('mic', t('collArtists'), () => goTo('/biblioteca/artistas'), String(artists.length)),
        linkRow('album', t('collAlbums'), () => goTo('/biblioteca/albumes'), String(albums.length)),
        linkRow('sell', t('collGenres'), () => goTo('/biblioteca/generos'), String(genres.length)),
        Row({
          width: '100%',
          gap: 8,
          paddingTop: 16,
          paddingLeft: 16,
          paddingRight: 8,
          alignItems: 'center',
          children: [
            Text({ text: t('libYourLists'), size: 18, weight: '700', color: tokens.text, flex: 1 }),
            Button({
              text: t('libNew'),
              icon: 'add',
              variant: 'text',
              onPress: () => import('../ui/sheets.js').then(({ newPlaylistSheet }) => newPlaylistSheet([])),
            }),
          ],
        }),
        playlists.length
          ? Container({
              width: '100%',
              children: playlists.map((playlist) =>
                Row({
                  width: '100%',
                  gap: 12,
                  paddingTop: 8,
                  paddingBottom: 8,
                  paddingLeft: 16,
                  paddingRight: 16,
                  alignItems: 'center',
                  cursor: 'pointer',
                  onPress: () => goTo(`/lista/${encodeURIComponent(playlist.id)}`),
                  children: [
                    coverGrid(playlist.tracks, 52, 12),
                    Column({
                      flex: 1,
                      gap: 4,
                      children: [
                        Text({ text: playlist.name, size: 16, weight: '500', color: tokens.text, lineClamp: 1 }),
                        Text({ text: t('libListSubtitle', { songs: countText(playlist.tracks.length) }), size: 12, color: tokens.textDim }),
                      ],
                    }),
                    Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
                  ],
                }),
              ),
            })
          : Text({ text: t('libListsEmpty'), size: 14, color: tokens.textDim, paddingLeft: 16, paddingRight: 16, lineHeight: 1.4 }),
      ],
    });
  };

  const paint = () => {
    if (query.trim() || sort !== 'recent') {
      bodyHost.update({ children: [filtered()] });
    } else {
      paintHub();
    }
  };

  const filterField = Input({
    placeholder: t('filtHintLibrary'),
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

  const sortButton = Button({
    text: SORTS().find((item) => item.id === sort).label,
    icon: 'sort',
    variant: 'text',
    onPress: () => {
      const order = SORTS();
      sort = order[(order.findIndex((item) => item.id === sort) + 1) % order.length].id;
      sortButton.update({ text: SORTS().find((item) => item.id === sort).label });
      paint();
    },
  });

  paintHub();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 8,
    children: [
      header(
        t('libTitle'),
        iconButton('add', t('playlistNew'), () => import('../ui/sheets.js').then(({ newPlaylistSheet }) => newPlaylistSheet([]))),
      ),
      Container({
        width: '100%',
        gap: 8,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          filterField,
          Row({ width: '100%', gap: 8, alignItems: 'center', children: [sortButton] }),
        ],
      }),
      bodyHost,
    ],
  });
};

/* ── collections ─────────────────────────────────────────────────────────── */

const collectionHeader = (title, subtitle, action) =>
  Row({
    width: '100%',
    gap: 12,
    paddingLeft: 16,
    paddingRight: 8,
    paddingTop: 16,
    alignItems: 'center',
    children: [
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: title, size: 24, weight: '700', color: tokens.text, lineClamp: 2 }),
          subtitle ? Text({ text: subtitle, size: 14, color: tokens.textDim }) : null,
        ].filter(Boolean),
      }),
      action || null,
    ],
  });

export const LikesScreen = () => {
  const tracks = library.get().likes;
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      collectionHeader(t('collLiked'), countText(tracks.length), null),
      ...(tracks.length
        ? rows(tracks)
        : [emptyState('favorite_border', t('collLikedEmptyTitle'), t('collLikedEmptyText'))]),
    ],
  });
};

export const DownloadsScreen = () => {
  const listHost = Column({ width: '100%', gap: 4 });
  let unsubscribe = null;

  const paint = () => {
    const state = downloads.get();
    const saved = library.get().downloads;
    const tasks = state.tasks.filter((task) => task.status !== 'done');
    const failed = tasks.filter((task) => task.status === 'error');
    listHost.update({
      children: [
        tasks.length
          ? sectionTitle(t('dlQueueHeader', { songs: countText(tasks.length) }), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 })
          : null,
        ...tasks.map((task) =>
          Row({
            width: '100%',
            gap: 12,
            paddingTop: 8,
            paddingBottom: 8,
            paddingLeft: 16,
            paddingRight: 8,
            alignItems: 'center',
            children: [
              coverArt(task.track, 48, 8),
              Column({
                flex: 1,
                gap: 4,
                children: [
                  Text({ text: task.track.title, size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
                  Text({
                    text:
                      task.status === 'error'
                        ? t('dlFailedMessage', { title: task.track.title, error: task.error })
                        : task.status === 'queued'
                          ? t('dlQueued')
                          : t('dlProgress', { percent: task.progress }),
                    size: 12,
                    color: task.status === 'error' ? tokens.danger : tokens.textDim,
                    lineClamp: 2,
                  }),
                ],
              }),
              iconButton('close', t('trackCancelDownload'), () => downloads.cancel(task.track.id)),
            ],
          }),
        ),
        saved.length
          ? sectionTitle(t('dlDownloaded'), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 })
          : null,
        ...saved.map((track, index) =>
          trackTile(track, {
            onPress: () => playList(saved, index),
            onMenu: () => trackMenu(track),
            owned: true,
            subtitle: t('dlOffline'),
          }),
        ),
        !saved.length && !tasks.length
          ? emptyState('download', t('dlEmptyTitle'), t('dlEmptyText'))
          : null,
        failed.length
          ? Row({
              width: '100%',
              paddingLeft: 16,
              paddingTop: 8,
              children: [Button({ text: t('dlClearFailed'), variant: 'text', onPress: () => downloads.clearFailed() })],
            })
          : null,
      ].filter(Boolean),
    });
  };

  paint();
  unsubscribe = downloads.subscribe(paint);
  listHost.onUnmount(() => unsubscribe?. ());
  return Column({ width: '100%', maxWidth: 640, alignSelf: 'center', paddingBottom: 24, children: [collectionHeader(t('dlTitle'), null, null), listHost] });
};

export const PhoneScreen = () => {
  const statusHost = Column({ width: '100%', gap: 8 });
  const listHost = Column({ width: '100%', gap: 4 });
  const chipsHost = Row({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16, wrap: 'wrap' });

  // The Local page files only what is on this device (state.locals) — never
  // a download or a streamed song — by folder, artist, album or genre.
  // `selected` drills into one group; searching always flattens to matches.
  let view = 'all';
  let query = '';
  let selected = null;

  const VIEWS = () => [
    { id: 'all', label: t('libLocalViewAll'), icon: 'music_note' },
    { id: 'folder', label: t('libLocalFolders'), icon: 'folder_open' },
    { id: 'artist', label: t('collArtists'), icon: 'mic' },
    { id: 'album', label: t('collAlbums'), icon: 'album' },
    { id: 'genre', label: t('collGenres'), icon: 'sell' },
  ];
  const UNKNOWN = {
    folder: 'libLocalNoFolder',
    artist: 'libLocalNoArtist',
    album: 'libLocalNoAlbum',
    genre: 'libLocalNoGenre',
  };
  const GROUP_ICON = { folder: 'folder_open', artist: 'mic', album: 'album', genre: 'sell' };

  const folderLeaf = (track) => {
    const folder = library.localFolder(track);
    return folder ? folder.split('/').filter(Boolean).pop() || null : null;
  };
  const subtitleOf = (track) =>
    [artistLabel(library.localArtist(track)), folderLeaf(track), formatDuration(track.duration)].filter(Boolean).join(' · ');

  const localRows = (tracks) =>
    tracks.map((track, index) =>
      trackTile(track, {
        onPress: () => playList(tracks, index),
        onMenu: () =>
          trackMenu(track, {
            onRemove: () => {
              localFiles.remove(track.localUri || track.id);
              library.removeLocal(track.id);
              paint();
            },
            removeLabel: t('trackDeleteDownload'),
          }),
        subtitle: subtitleOf(track),
      }),
    );

  const groupRow = (group) => {
    const isFolder = view === 'folder';
    const leaf = isFolder && group.name ? group.name.split('/').filter(Boolean).pop() : group.name;
    return Row({
      width: '100%',
      gap: 12,
      paddingTop: 8,
      paddingBottom: 8,
      paddingLeft: 16,
      paddingRight: 16,
      alignItems: 'center',
      cursor: 'pointer',
      onPress: () => {
        selected = { kind: view, name: group.name };
        paint();
      },
      children: [
        Container({
          width: 52,
          height: 52,
          borderRadius: view === 'artist' ? 999 : 12,
          overflow: 'hidden',
          children: [coverArt(group.tracks[0] || null, 52, view === 'artist' ? 999 : 12)],
        }),
        Column({
          flex: 1,
          gap: 4,
          children: [
            Text({ text: leaf || t(UNKNOWN[view]), size: 16, weight: '500', color: tokens.text, lineClamp: 1 }),
            isFolder && group.name && group.name !== leaf
              ? Text({ text: group.name, size: 12, color: tokens.textFaint, lineClamp: 1 })
              : null,
            Text({ text: countText(group.tracks.length), size: 12, color: tokens.textDim }),
          ].filter(Boolean),
        }),
        Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
      ],
    });
  };

  function paint() {
    const locals = library.get().locals;
    chipsHost.update({
      children: VIEWS().map((item) =>
        pill(item.label, view === item.id && !query, () => {
          view = item.id;
          selected = null;
          paint();
        }, item.icon),
      ),
    });

    const text = query.trim().toLowerCase();
    if (text) {
      const found = locals.filter((track) =>
        [track.title, library.localArtist(track), library.localFolder(track), track.album, library.genreOf(track)]
          .join(' ')
          .toLowerCase()
          .includes(text),
      );
      listHost.update({
        children: found.length
          ? [Text({ text: countText(found.length), size: 12, color: tokens.textFaint, paddingLeft: 16 }), ...localRows(found)]
          : [emptyState('search_off', t('filtNoResultsTitle'), t('filtNoResultsText'))],
      });
      return;
    }

    if (selected) {
      const group = library.localGroups(selected.kind).find((item) => item.name === selected.name);
      const tracks = group ? group.tracks : [];
      const label = selected.name || t(UNKNOWN[selected.kind]);
      listHost.update({
        children: [
          Row({
            width: '100%',
            gap: 12,
            paddingTop: 12,
            paddingBottom: 4,
            paddingLeft: 16,
            paddingRight: 16,
            alignItems: 'center',
            cursor: 'pointer',
            onPress: () => {
              selected = null;
              paint();
            },
            children: [
              Icon({ name: 'arrow_back', size: 22, color: tokens.text }),
              Column({
                flex: 1,
                gap: 4,
                children: [
                  Text({ text: label, size: 18, weight: '700', color: tokens.text, lineClamp: 1 }),
                  Text({ text: countText(tracks.length), size: 12, color: tokens.textDim }),
                ],
              }),
            ],
          }),
          ...(tracks.length ? localRows(tracks) : [emptyState(GROUP_ICON[selected.kind] || 'music_note', t('collEmptyTitle'), t('libPhoneEmptyText'))]),
        ],
      });
      return;
    }

    if (view === 'all') {
      listHost.update({
        children: locals.length
          ? localRows(locals)
          : [emptyState('smartphone', t('libPhoneEmptyTitle'), t('libPhoneEmptyText'))],
      });
      return;
    }

    const groups = library.localGroups(view);
    listHost.update({
      children: groups.length
        ? groups.map((group) => groupRow(group))
        : [emptyState('smartphone', t('libPhoneEmptyTitle'), t('libPhoneEmptyText'))],
    });
  }

  const importFiles = async(files) => {
    if (!files?.length) return;
    statusHost.update({
      children: [
        Row({ gap: 8, paddingLeft: 16, children: [Icon({ name: 'hourglass_top', size: 16, color: tokens.accent }), Text({ text: t('trackPreparing'), size: 14, color: tokens.textDim })] }),
      ],
    });
    try {
      const tracks = await localFiles.addFiles(files);
      const added = library.addLocal(tracks);
      paint();
      statusHost.update({ children: [] });
      if (added) toast(t('commonSongCount', { count: added }), 'success');
    } catch (error) {
      statusHost.update({ children: [] });
      toast(String(error?.message || error), 'error');
    }
  };

  const importUriTracks = (tracks) => {
    const added = library.addLocal(tracks);
    paint();
    toast(t('commonSongCount', { count: added }), added ? 'success' : 'warning');
  };

  // Files and folders side by side in one row: the folder picker must not
  // depend on the native plugin being present in this build (it was hidden
  // entirely on phones whose APK predates it). FilePicker's directory mode
  // uses the MediaLibrary tree picker when the APK ships it and the
  // browser folder picker otherwise, so the button always shows.
  // `audio/*` alone leaves out files the OS reports as octet-stream or
  // video/mp4: on Android an .m4a or .opus with no MIME mapping was not even
  // shown in the picker. The extensions are the same list spelled out.
  const AUDIO_ACCEPT = 'audio/*,.mp3,.m4a,.m4b,.aac,.flac,.ogg,.oga,.opus,.wav,.wma,.aiff,.aif,.mp4,.webm,.amr,.mid,.midi';
  const filesPicker = FilePicker({
    label: 'Archivos',
    icon: 'library_music',
    accept: AUDIO_ACCEPT,
    multiple: true,
    maxSize: 300 * 1024 * 1024,
    flex: 1,
    onFiles: async(files, meta) => {
      await importFiles(files);
      if (meta?.rejected?.length) toast(`${meta.rejected.length} × ${t('trackDownloadError')}`, 'warning');
    },
  });

  const folderPicker = FilePicker({
    label: t('libPickFolder'),
    icon: 'folder_open',
    directory: true,
    accept: AUDIO_ACCEPT,
    multiple: true,
    flex: 1,
    onEntries: async(entries) => {
      const files = (entries || []).filter((entry) => entry.file).map((entry) => entry.file);
      const uriTracks = (entries || [])
        .filter((entry) => !entry.file && entry.uri)
        .map((entry) => ({
          id: `device:${entry.uri}`,
          title: entry.title || entry.name || 'Audio',
          artist: entry.artist || '',
          album: entry.album || null,
          genre: entry.genre || null,
          duration: entry.duration ?? null,
          size: entry.size ?? null,
          folder: entry.folder || folderFromUri(entry.uri),
          localUri: entry.uri,
        }));
      if (files.length) await importFiles(files);
      if (uriTracks.length) importUriTracks(uriTracks);
    },
  });

  const searchField = Input({
    placeholder: t('filtHintLibrary'),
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

  paint();
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    gap: 8,
    children: [
      collectionHeader(t('libLocalTitle'), countText(library.get().locals.length), null),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [Row({ width: '100%', gap: 12, children: [filesPicker, folderPicker] })] }),
      statusHost,
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [searchField] }),
      chipsHost,
      listHost,
    ],
  });
};

export const HistoryScreen = () => {
  const state = library.get();
  const entries = state.history;
  const months = t('histMonths').split(',');
  const dayLabel = (date) => {
    const today = new Date();
    const same = (other) => other.toDateString() === date.toDateString();
    const yesterday = new Date(today.getTime() - 86400000);
    if (same(today)) return t('histToday');
    if (same(yesterday)) return t('histYesterday');
    return t('histDate', { day: date.getDate(), month: months[date.getMonth()] });
  };

  const groups = [];
  for (const entry of entries) {
    const label = dayLabel(new Date(entry.at));
    if (!groups.length || groups[groups.length - 1].label !== label) groups.push({ label, entries: [] });
    groups[groups.length - 1].entries.push(entry);
  }

  const clearButton = Container({
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('histClear'),
    onPress: () => {
      import('../ui/sheets.js').then(({ confirmDialog }) =>
        confirmDialog({
          title: t('histClear'),
          text: t('histClearText'),
          onConfirm: () => {
            library.clearHistory();
            goTo('/biblioteca/historial');
          },
        }),
      );
    },
    children: [Icon({ name: 'delete_outline', size: 20, color: tokens.textDim })],
  });

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      collectionHeader(t('histTitle'), countText(entries.length), entries.length ? clearButton : null),
      ...(entries.length
        ? groups.flatMap((group) => [
            sectionTitle(group.label, null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
            ...group.entries.map((entry) =>
              trackTile(entry.track, {
                onPress: () => player.playTrack(entry.track, 'songs'),
                onMenu: () => trackMenu(entry.track),
                subtitle: `${artistLabel(entry.track.artist)}${library.plays(entry.track.id) > 1 ? ` · ${library.plays(entry.track.id)}×` : ''}`,
              }),
            ),
          ])
        : [emptyState('history', t('histEmptyTitle'), t('histEmptyText'))]),
    ],
  });
};

/* ── groups ──────────────────────────────────────────────────────────────── */

const GROUPS = {
  artistas: { kind: 'artist', title: 'collArtists', icon: 'mic', empty: 'collArtistsEmpty' },
  albumes: { kind: 'album', title: 'collAlbums', icon: 'album', empty: 'collAlbumsEmpty' },
  generos: { kind: 'genre', title: 'collGenres', icon: 'sell', empty: 'collGenreEmptyText' },
};

export const GroupsScreen = () => {
  const path = getCurrentPath() || '';
  const key = path.includes('/albumes') ? 'albumes' : path.includes('/generos') ? 'generos' : 'artistas';
  const config = GROUPS[key] || GROUPS.artistas;
  const groups = library.groups(config.kind);
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      collectionHeader(t(config.title), countText(groups.length), null),
      ...(groups.length
        ? groups.map((group) =>
            Row({
              width: '100%',
              gap: 12,
              paddingTop: 8,
              paddingBottom: 8,
              paddingLeft: 16,
              paddingRight: 16,
              alignItems: 'center',
              cursor: 'pointer',
              onPress: () => goTo(`/biblioteca/${key}/${encodeURIComponent(group.name)}`),
              children: [
                Container({
                  width: 52,
                  height: 52,
                  borderRadius: config.kind === 'artist' ? 999 : 12,
                  overflow: 'hidden',
                  children: [coverArt(group.tracks[0] || null, 52, config.kind === 'artist' ? 999 : 12)],
                }),
                Column({
                  flex: 1,
                  gap: 4,
                  children: [
                    Text({ text: group.name, size: 16, weight: '500', color: tokens.text, lineClamp: 1 }),
                    Text({ text: countText(group.tracks.length), size: 12, color: tokens.textDim }),
                  ],
                }),
                Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
              ],
            }),
          )
        : [emptyState(config.icon, t('collEmptyTitle'), t(config.empty))]),
    ],
  });
};

export const GroupScreen = () => {
  const params = useParams() || {};
  const key = params.kind || 'artistas';
  const config = GROUPS[key] || GROUPS.artistas;
  const name = decodeURIComponent(String(params.name || ''));
  const group = library.groups(config.kind).find((item) => item.name === name);
  const tracks = group ? group.tracks : [];
  const playAll = Container({
    width: 44,
    height: 44,
    borderRadius: 999,
    bgColor: tokens.accent,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('homePlayAll'),
    onPress: () => playList(tracks, 0),
    children: [Icon({ name: 'play_arrow', size: 26, color: tokens.accentInk })],
  });
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      collectionHeader(name, countText(tracks.length), tracks.length ? playAll : null),
      ...(tracks.length
        ? rows(tracks)
        : [emptyState(config.icon, t('collEmptyTitle'), t(config.empty))]),
    ],
  });
};

/** A playlist's screen is the same list, with its own header and actions. */
export const collectionTracks = (tracks) => rows(tracks);
