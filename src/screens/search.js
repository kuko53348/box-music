// screens/search.js — Buscar: the field, the three scopes (Todo · Mi música ·
// YouTube), and the four result tabs of the Android app. A song you already
// have is blue with a check, and its heart is filled.
import { Column, Row, Text, Icon, Container, Input, Button, goTo, useQueryParams } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { artistLabel } from '../core/format.js';
import { library } from '../data/library.js';
import { player } from '../data/player.js';
import { searchYoutube } from '../data/youtube.js';
import { searchCache } from '../data/searchCache.js';
import { trackTile, pill, coverArt, emptyState, iconButton, sectionTitle, selectionActionBar, toast } from '../ui/components.js';
import { trackMenu } from '../ui/trackMenu.js';
import { addToPlaylistSheet } from '../ui/sheets.js';

const SCOPES = () => [
  { id: 'all', label: t('searchScopeAll'), icon: 'layers' },
  { id: 'mine', label: t('searchScopeMine'), icon: 'graphic_eq' },
  { id: 'youtube', label: t('searchScopeYoutube'), icon: 'public' },
];

const TABS = () => [
  { id: 'songs', label: t('searchTabSongs') },
  { id: 'artists', label: t('searchTabArtists') },
  { id: 'lists', label: t('searchTabPlaylists') },
  { id: 'albums', label: t('searchTabAlbums') },
];

const scout = (track, query) => {
  const text = String(query || '').toLowerCase();
  if (!text) return true;
  return `${track.title} ${track.artist}`.toLowerCase().includes(text);
};

const openTrack = (tracks, index) => player.playQueue(tracks, index, 'songs');

const ownedIds = () => new Set(library.known().map((track) => track.id));

export const SearchScreen = () => {
  const params = useQueryParams() || {};
  const initial = typeof params.q === 'string' ? params.q : '';

  let scope = 'all';
  let tabId = 'songs';
  let query = initial;
  let results = [];
  let source = 'none';
  let loading = false;
  let requestId = 0;
  let selecting = false;
  const selectedIds = new Set();
  let selectableTracks = [];

  const field = Input({
    value: initial,
    placeholder: t('searchHint'),
    iconLeft: 'search',
    iconColor: tokens.textDim,
    iconSize: 22,
    clearable: true,
    fullWidth: true,
    variant: 'filled',
    borderRadius: 12,
    onChange: (value) => {
      query = value;
      if (!value) paintIdle();
    },
    onEnter: (value) => {
      query = value;
      run(value);
    },
  });

  const clearButton = Container({
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('searchClear'),
    onPress: () => {
      field.update({ value: '' });
      query = '';
      paintIdle();
    },
    children: [Icon({ name: 'close', size: 22, color: tokens.textDim })],
  });

  const searchRow = Row({
    width: '100%',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 16,
    alignItems: 'center',
    children: [Container({ flex: 1, children: [field] }), clearButton],
  });

  const chipsHost = Row({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16, wrap: 'wrap' });

  const paintChips = () => {
    chipsHost.update({
      children: SCOPES().map((item) =>
        pill(item.label, scope === item.id, () => {
          scope = item.id;
          paintChips();
          if (query) run(query);
          else paintIdle();
        }, item.icon),
      ),
    });
  };

  const resultsHost = Column({ width: '100%', gap: 4 });
  const selectBarHost = Column({ width: '100%', gap: 8 });
  const headHost = Column({ width: '100%', gap: 8 });
  // The waiting state fills the free height and centers its spinner. As a row
  // stacked under the chips it sat glued to the top, which read as "nothing
  // happened" on a tall screen.
  const loadingHost = Container({
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    visible: false,
    children: [
      Icon({ name: 'progress_activity', size: 20, color: tokens.accent }),
      Text({ text: t('searchSearching'), size: 14, color: tokens.textDim }),
    ],
  });

  const tabsRow = () => {
    const tabs = TABS();
    return Container({
      width: '100%',
      borderBottom: `1px solid ${tokens.border}`,
      // The four labels are 319 px wide with their gaps: at 320 (the floor)
      // the last one was cut. The Android TabBar is `isScrollable`, so the
      // strip scrolls sideways instead of clipping.
      overflowX: 'auto',
      children: [
        Row({
          width: 'max-content',
          gap: 24,
          paddingLeft: 16,
          paddingRight: 16,
          children: tabs.map((item) =>
            Column({
              gap: 8,
              cursor: 'pointer',
              onPress: () => {
                tabId = item.id;
                // The label colour and the underline are decided when the row
                // is built: without rebuilding it the indicator stayed on the
                // first tab while the content below changed.
                headHost.update({ children: [tabsRow()] });
                paintResults();
              },
              children: [
                Text({
                  text: item.label,
                  size: 16,
                  weight: tabId === item.id ? '700' : '500',
                  color: tabId === item.id ? tokens.accent : tokens.textDim,
                }),
                Container({
                  width: '100%',
                  height: 2,
                  borderRadius: 4,
                  bgColor: tabId === item.id ? tokens.accent : 'transparent',
                }),
              ],
            }),
          ),
        }),
      ],
    });
  };

  // Multi-select over song rows: while it is on, a row tap toggles its
  // check instead of playing, and the bar above the list acts on the whole
  // selection at once (play, add to a playlist, favorite).
  const selectedTracks = () => selectableTracks.filter((track) => selectedIds.has(track.id));
  const paintSelectBar = () => {
    if (selecting) {
      const chosen = selectedTracks();
      selectBarHost.update({
        children: [
          Container({
            width: '100%',
            paddingLeft: 16,
            paddingRight: 16,
            children: [
              selectionActionBar({
                count: chosen.length,
                onCancel: () => exitSelection(),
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
    selectBarHost.update({
      children: selectableTracks.length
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
                    repaintSelection();
                  },
                }),
              ],
            }),
          ]
        : [],
    });
  };
  const repaintSelection = () => {
    if (tabId && results.length) paintResults();
    else renderMine();
  };
  const toggleSelected = (track) => {
    if (selectedIds.has(track.id)) selectedIds.delete (track.id);
    else selectedIds.add(track.id);
    repaintSelection();
  };
  const exitSelection = () => {
    selecting = false;
    selectedIds.clear();
    repaintSelection();
  };
  const renderMine = () => {
    const mine = library.known().filter((track) => scout(track, query)).slice(0, 30);
    selectableTracks = mine;
    resultsHost.update({
      visible: true,
      children: mine.length
        ? [
            sectionTitle(t('searchInYourMusic'), null, { paddingTop: 8, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
            ...playRows(mine),
            Row({
              width: '100%',
              justifyContent: 'center',
              paddingTop: 8,
              paddingBottom: 8,
              children: [
                Button({
                  text: t('searchMineOnYoutube'),
                  variant: 'text',
                  icon: 'public',
                  onPress: () => {
                    scope = 'youtube';
                    paintChips();
                    run(query);
                  },
                }),
              ],
            }),
          ]
        : [emptyState('search_off', t('searchMineNoneTitle'), t('searchMineNoneText'))],
    });
    if (!mine.length) paintSelectBar();
  };

  const playRows = (tracks) => {
    selectableTracks = tracks;
    const rows = tracks.map((track, index) =>
      trackTile(track, {
        selected: selecting ? selectedIds.has(track.id) : undefined,
        onPress: () => (selecting ? toggleSelected(track) : openTrack(tracks, index)),
        onLongPress: () => {
          selecting = true;
          toggleSelected(track);
        },
        onMenu: selecting ? undefined : () => trackMenu(track),
        owned: ownedIds().has(track.id),
        subtitle: `${artistLabel(track.artist)}${track.duration ? ` · ${Math.floor(track.duration / 60)}:${String(Math.floor(track.duration % 60)).padStart(2, '0')}` : ''}`,
      }),
    );
    paintSelectBar();
    return rows;
  };

  const artistRows = () => {
    const map = new Map();
    for (const track of results) {
      const name = track.artist || t('commonUnknownArtist');
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(track);
    }
    return [...map.entries()].map(([name, tracks]) =>
      Row({
        width: '100%',
        gap: 12,
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'center',
        cursor: 'pointer',
        onPress: () => goTo(`/buscar/artista/${encodeURIComponent(name)}`),
        children: [
          Container({
            width: 48,
            height: 48,
            borderRadius: 999,
            overflow: 'hidden',
            children: [coverArt(tracks[0], 48, 999)],
          }),
          Column({
            flex: 1,
            gap: 4,
            children: [
              Text({ text: name, size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
              Text({ text: t('commonSongCount', { count: tracks.length }), size: 14, color: tokens.textDim, lineClamp: 1 }),
            ],
          }),
          Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
        ],
      }),
    );
  };

  const albumRows = () => {
    const map = new Map();
    for (const track of results) {
      const name = track.album;
      if (!name) continue;
      if (!map.has(name)) map.set(name, []);
      map.get(name).push(track);
    }
    return [...map.entries()].map(([name, tracks]) =>
      Row({
        width: '100%',
        gap: 12,
        paddingTop: 8,
        paddingBottom: 8,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'center',
        cursor: 'pointer',
        onPress: () => goTo(`/buscar/album/${encodeURIComponent(name)}`),
        children: [
          coverArt(tracks[0], 48, 8),
          Column({
            flex: 1,
            gap: 4,
            children: [
              Text({ text: name, size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
              Text({ text: artistLabel(tracks[0].artist), size: 14, color: tokens.textDim, lineClamp: 1 }),
            ],
          }),
          Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
        ],
      }),
    );
  };

  const listRows = () => {
    const text = String(query || '').toLowerCase();
    return library
      .get()
      .playlists.filter((playlist) => playlist.name.toLowerCase().includes(text))
      .map((playlist) =>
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
            coverArt(playlist.tracks[0] || null, 48, 8),
            Column({
              flex: 1,
              gap: 4,
              children: [
                Text({ text: playlist.name, size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
                Text({ text: t('commonSongCount', { count: playlist.tracks.length }), size: 14, color: tokens.textDim }),
              ],
            }),
            Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
          ],
        }),
      );
  };

  const paintResults = () => {
    loadingHost.update({ visible: false });
    resultsHost.update({ visible: true });
    const empty = () =>
      emptyState('search_off', tabId === 'songs' ? t('searchNoResults') : tabId === 'artists' ? t('searchNoArtists') : tabId === 'lists' ? t('searchNoPlaylists') : t('searchNoAlbums'),
        tabId === 'songs' ? t('searchTryOtherWords') : tabId === 'albums' ? t('searchNoAlbumsText') : null);
    if (!results.length) {
      selectableTracks = [];
      paintSelectBar();
      resultsHost.update({ children: [empty()] });
      return;
    }
    const rows = tabId === 'songs' ? playRows(results) : tabId === 'artists' ? artistRows() : tabId === 'lists' ? listRows() : albumRows();
    // A tab can be empty even when the search found something (no playlists,
    // no albums): it used to render a blank area under the tabs.
    resultsHost.update({ children: rows.length ? rows : [empty()] });
  };

  const paintIdle = () => {
    loadingHost.update({ visible: false });
    resultsHost.update({ visible: true });
    headHost.update({ children: [] });
    selecting = false;
    selectedIds.clear();
    selectableTracks = [];
    paintSelectBar();
    if (!query && !library.get().searches.length) {
      resultsHost.update({
        children: [
          emptyState('library_music', t('searchMineStartTitle'), t('searchMineStartText')),
        ],
      });
      return;
    }
    if (!query) {
      resultsHost.update({
        children: [
          sectionTitle(t('searchRecent'), null, { paddingTop: 16, paddingBottom: 8, paddingLeft: 16, paddingRight: 16 }),
          ...library.get().searches.map((item) =>
            Row({
              width: '100%',
              gap: 12,
              height: 48,
              paddingLeft: 16,
              paddingRight: 8,
              alignItems: 'center',
              children: [
                // The pressable area ends before the close button: nested
                // inside the row's own press, the tap bubbled up, re-ran
                // the search and re-added the entry being removed.
                Container({
                  flex: 1,
                  height: 48,
                  alignItems: 'center',
                  justifyContent: 'flex-start',
                  cursor: 'pointer',
                  onPress: () => {
                    field.update({ value: item });
                    query = item;
                    run(item);
                  },
                  children: [
                    Row({
                      width: '100%',
                      gap: 12,
                      alignItems: 'center',
                      children: [
                        Icon({ name: 'history', size: 20, color: tokens.textDim }),
                        Text({ text: item, size: 16, color: tokens.text, flex: 1, lineClamp: 1 }),
                      ],
                    }),
                  ],
                }),
                iconButton('close', t('searchRemove'), (event) => {
                  event?.stopPropagation?. ();
                  library.removeSearch(item);
                  paintIdle();
                }),
              ],
            }),
          ),
        ],
      });
      return;
    }
    if (scope === 'youtube') {
      resultsHost.update({ children: [emptyState('public', t('searchNoResults'), t('searchTryOtherWords'))] });
      return;
    }
    renderMine();
  };

  const run = async(value) => {
    const text = String(value || '').trim();
    if (!text) {
      paintIdle();
      return;
    }
    library.addSearch(text);
    selecting = false;
    selectedIds.clear();
    selectableTracks = [];
    paintSelectBar();
    const token = ++requestId;
    loading = true;
    loadingHost.update({ visible: true });
    resultsHost.update({ visible: false, children: [] });

    if (scope !== 'youtube') {
      const mine = library.known().filter((track) => scout(track, text));
      if (scope === 'mine') {
        if (token === requestId) {
          loading = false;
          headHost.update({ children: [] });
          results = mine;
          searchCache.set(mine);
          loadingHost.update({ visible: false });
          resultsHost.update({
            visible: true,
            children: mine.length
              ? playRows(mine)
              : [emptyState('search_off', t('searchMineNoneTitle'), t('searchMineNoneText'))],
          });
        }
        return;
      }
      if (mine.length) {
        headHost.update({ children: [] });
        loadingHost.update({ visible: false });
        resultsHost.update({
          visible: true,
          children: [
            sectionTitle(t('searchInYourMusic'), null, { paddingTop: 8, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
            ...playRows(mine.slice(0, 4)),
            sectionTitle(t('searchFromYoutube'), null, { paddingTop: 16, paddingBottom: 4, paddingLeft: 16, paddingRight: 16 }),
            Row({
              width: '100%',
              gap: 12,
              padding: 24,
              justifyContent: 'center',
              children: [
                Icon({ name: 'progress_activity', size: 20, color: tokens.accent }),
                Text({ text: t('searchSearching'), size: 14, color: tokens.textDim }),
              ],
            }),
          ],
        });
      }
    }

    const data = await searchYoutube(text, 30);
    if (token !== requestId) return;
    loading = false;
    results = data.items;
    source = data.source;
    searchCache.set(results);
    if (!results.length) {
      headHost.update({ children: [] });
      loadingHost.update({ visible: false });
      resultsHost.update({
        visible: true,
        children: [
          emptyState(
            'cloud_off',
            t('searchFailed'),
            data.source === 'none' ? t('radioLoadError') : t('searchTryOtherWords'),
            Button({ text: t('commonRetry'), variant: 'outlined', onPress: () => run(text) }),
          ),
        ],
      });
      return;
    }
    tabId = 'songs';
    headHost.update({
      children: [
        tabsRow(),
      ],
    });
    paintResults();
  };

  paintChips();
  if (initial) run(initial);
  else paintIdle();

  return Column({
    width: '100%',
    maxWidth: 640,
    minHeight: '100%',
    alignSelf: 'center',
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
    children: [searchRow, chipsHost, headHost, selectBarHost, loadingHost, resultsHost],
  });
};
