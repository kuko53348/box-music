// app.js — the shell: one <audio> element that never unmounts, the mini player
// above the custom tabs, and every route of the Android app. Screens are
// functions; navigation is the router; playback is the one store that crosses
// every screen.
import { runApp, Scaffold, Column, Modal, Input, Button, Text, getCurrentPath, replace, subscribe, ensureErrorReporter, atLeast } from 'flet-box';
import './database/themes.js';
import { tokens, backgroundById } from './database/themes.js';
import { settings } from './core/prefs.js';
import { t } from './core/i18n.js';
import { audioWidget } from './data/player.js';
import { startGenreFinder } from './data/genreFinder.js';
import { miniPlayer } from './ui/miniPlayer.js';
import { navBar, navSidebar } from './ui/navBar.js';
import { HomeScreen } from './screens/home.js';
import { SearchScreen } from './screens/search.js';
import { RadioScreen } from './screens/radio.js';
import { GlobeScreen } from './screens/globe.js';
import { WorldScreen, CountryScreen } from './screens/world.js';
import {
  LibraryScreen,
  LikesScreen,
  DownloadsScreen,
  PhoneScreen,
  HistoryScreen,
  GroupsScreen,
  GroupScreen,
} from './screens/library.js';
import { PlaylistScreen, MixScreen } from './screens/playlist.js';
import { SettingsScreen, BatteryScreen, AboutScreen, APP_VERSION } from './screens/settings.js';
import { NowPlayingScreen } from './screens/nowPlaying.js';
import { LyricsScreen, KaraokeScreen } from './screens/lyrics.js';
import { ArtistScreen, AlbumScreen } from './screens/artist.js';

const buildRoutes = () => ({
  '/': HomeScreen,
  '/buscar': SearchScreen,
  '/buscar/artista/:name': ArtistScreen,
  '/buscar/album/:name': AlbumScreen,
  '/radio': RadioScreen,
  '/radio/globo': GlobeScreen,
  '/radio/mundo': WorldScreen,
  '/radio/mundo/:code': CountryScreen,
  '/biblioteca': LibraryScreen,
  '/biblioteca/megusta': LikesScreen,
  '/biblioteca/descargas': DownloadsScreen,
  '/biblioteca/celular': PhoneScreen,
  '/biblioteca/historial': HistoryScreen,
  '/biblioteca/artistas': GroupsScreen,
  '/biblioteca/albumes': GroupsScreen,
  '/biblioteca/generos': GroupsScreen,
  '/biblioteca/:kind/:name': GroupScreen,
  '/lista/:id': PlaylistScreen,
  '/mix/:id': MixScreen,
  '/ajustes': SettingsScreen,
  '/ajustes/bateria': BatteryScreen,
  '/ajustes/acerca': AboutScreen,
  '/reproduciendo': NowPlayingScreen,
  '/letra': LyricsScreen,
  '/karaoke': KaraokeScreen,
});

// On the player, the lyrics and karaoke the Android app hides the tabs and the
// mini player. The <audio> element still has to stay mounted, so the chrome is
// a wrapper that hides — it is never removed.
const PLAYER_ROUTES = ['/reproduciendo', '/letra', '/karaoke'];
// Adaptive scaffold: on a phone the five tabs are a bottom bar; from `md` up
// they are a pinned sidebar and the bottom keeps only the mini player.
const wide = atLeast('md');
const chrome = Column({ width: '100%', children: wide ? [miniPlayer()] : [miniPlayer(), navBar()] });
const sidebar = wide ? navSidebar() : null;

// The icon pack (Ajustes → Iconos) is one attribute icons.css reads.
const applyIconPack = () => {
  if (typeof document !== 'undefined') document.body.dataset.icons = settings.get().iconPack || 'filled';
};
applyIconPack();
// AppBar theme (Ajustes → Barra superior): one attribute the framework reads.
const applyAppBarTheme = () => {
  if (typeof document !== 'undefined') document.body.dataset.appbar = settings.get().appBarTheme || 'solid';
};
applyAppBarTheme();
settings.subscribe(applyAppBarTheme);
settings.subscribe(applyIconPack);

const paintChrome = (path) => {
  const hidden = PLAYER_ROUTES.some((route) => path === route || path.startsWith(`${route}/`));
  chrome.update({ display: hidden ? 'none' : 'flex' });
  sidebar?.update({ display: hidden ? 'none' : 'flex' });
};

const bottomBar = Column({ width: '100%', children: [audioWidget(), chrome] });

const app = Scaffold({
  routes: buildRoutes(),
  bottomBar,
  // navSidebar() is already a CollapsibleSideBar (rail, pin and header): the
  // Scaffold uses it as-is instead of wrapping it in a second one.
  leftNavBar: sidebar ? () => sidebar : null,
  backgroundColor: tokens.background,
  gradient: backgroundById(settings.get().background),
});

// The tab bar learns the route from the shell, not from each screen.
paintChrome(getCurrentPath() || '/');
subscribe(() => paintChrome(getCurrentPath() || '/'));

// The reader changed language, name or background. The bar and the current
// screen were built with the old values, so the route repaints; the audio
// element lives in the bottom bar and is never rebuilt.
settings.subscribe(() => {
  const state = settings.get();
  app.update({ gradient: backgroundById(state.background) });
  replace(getCurrentPath());
});

// The error modal's issue button files the report in this app's repo.
ensureErrorReporter({
  githubRepo: 'kuko53348/dr-music-fletbox',
  frameworkRepo: 'kuko53348/flet-box',
  appName: 'DR Music',
  appVersion: APP_VERSION,
});
runApp(app, 'root');
startGenreFinder();

// First run: the same welcome the Android app shows, reduced to what the web
// needs (a name for the greeting, and a clear "start").
if (!settings.get().onboarded) {
  let name = '';
  const input = Input({
    label: t('welcomeNameLabel'),
    placeholder: t('welcomeNameHint'),
    fullWidth: true,
    variant: 'outlined',
    onChange: (value) => {
      name = value;
    },
    onEnter: (value) => {
      name = value;
    },
  });
  const modal = Modal({
    title: t('welcomeTitle'),
    content: Column({
      width: '100%',
      gap: 12,
      children: [
        Text({ text: t('welcomeSubtitle'), size: 14, color: tokens.textSecondary }),
        Text({ text: t('welcomeNamePrivacy'), size: 12, color: tokens.textDisabled }),
        input,
      ],
    }),
    actions: [
      Button({
        text: t('welcomeStart'),
        variant: 'filled',
        bgColor: tokens.accent,
        textColor: tokens.accentInk,
        onPress: () => {
          settings.set({ name: String(name || '').trim(), onboarded: true });
          modal.close();
        },
      }),
    ],
    closeOnOverlayClick: false,
  });
  modal.open();
}
