// ui/navBar.js — the five tabs. The framework's BottomNavigation paints its
// active plate over the whole tab; the Android app paints a small pill behind
// the icon only, so this bar composes the same thing from Containers and
// listens to the router to know which tab is current.
import { Container, Row, Column, Text, Icon, goTo, subscribe, getCurrentPath, CollapsibleSideBar, BottomSheet, setTheme, getTheme, Tooltip } from 'flet-box';
import { tokens, backgrounds, backgroundById, backgroundLabel } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { settings } from '../core/prefs.js';

const tabs = () => [
  { icon: 'home', label: t('shellHome'), route: '/', match: (path) => path === '/' || path.startsWith('/mix') },
  { icon: 'search', label: t('shellSearch'), route: '/buscar', match: (path) => path.startsWith('/buscar') },
  // The Android shell uses Lucide's radio and library: online is the
  // broadcast cut and library the books cut of Material Symbols.
  { icon: 'online', label: t('shellRadio'), route: '/radio', match: (path) => path.startsWith('/radio') },
  { icon: 'library', label: t('shellLibrary'), route: '/biblioteca', match: (path) => path.startsWith('/biblioteca') || path.startsWith('/lista') },
  { icon: 'settings', label: t('shellSettings'), route: '/ajustes', match: (path) => path.startsWith('/ajustes') },
];

export const navBar = () => {
  const items = tabs();
  const buttons = items.map((item) => {
    const pill = Container({
      width: 56,
      height: 32,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
      bgColor: 'transparent',
      children: [Icon({ name: item.icon, size: 22, color: tokens.textFaint })],
    });
    const label = Text({ text: item.label, size: 12, weight: '500', color: tokens.textFaint, lineClamp: 1 });
    const button = Column({
      flex: 1,
      height: 64,
      gap: 4,
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      onPress: () => goTo(item.route),
      'aria-label': item.label,
      children: [pill, label],
    });
    return { item, pill, label, button };
  });

  const paint = (path) => {
    buttons.forEach(({ item, pill, label, button }) => {
      const active = item.match(path);
      pill.update({ bgColor: active ? tokens.accentSoft : 'transparent' });
      // The active tab is the filled cut of its glyph, like a selected
      // Material icon; the rest stay outline.
      pill.update({ children: [Icon({ name: item.icon, size: 22, color: active ? tokens.accent : tokens.textFaint, fill: active })] });
      label.update({ color: active ? tokens.text : tokens.textFaint, weight: active ? '600' : '500' });
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
  };

  const bar = Row({
    width: '100%',
    height: 64,
    alignItems: 'center',
    bgColor: tokens.surface,
    borderTop: `1px solid ${tokens.border}`,
    children: buttons.map((entry) => entry.button),
  });

  // barTheme: the same tab bar dressed like the framework's BottomNavigation
  // presets (Ajustes → Barra inferior). Re-applied when the setting changes.
  const paintTheme = () => {
    const theme = settings.get().barTheme || 'solid';
    const style = {
      solid: { bgColor: tokens.surface, borderRadius: undefined, backdropFilter: undefined, border: undefined, boxShadow: undefined, margin: undefined },
      glass: { bgColor: tokens.glass, borderRadius: 24, backdropFilter: 'blur(16px)', border: `1px solid ${tokens.glassBorder}`, boxShadow: undefined, margin: 8 },
      neon: { bgColor: tokens.surface, borderRadius: 999, backdropFilter: undefined, border: `1px solid ${tokens.accent}`, boxShadow: `0 0 18px ${tokens.accentSoft}`, margin: 8 },
      floating: { bgColor: tokens.surface2, borderRadius: 999, backdropFilter: undefined, border: `1px solid ${tokens.border}`, boxShadow: `0 8px 24px ${tokens.shadow}`, margin: 8 },
      bounce: { bgColor: tokens.surface, borderRadius: 24, backdropFilter: undefined, border: `1px solid ${tokens.border}`, boxShadow: undefined, margin: 8 },
      spotlight: { bgColor: tokens.surface2, borderRadius: 999, backdropFilter: undefined, border: `1px solid ${tokens.border}`, boxShadow: `0 -8px 24px ${tokens.accentSoft}`, margin: 8 },
    }[theme] || {};
    // No margin: the bar is 100% wide inside a fixed shell, so a margin
    // pushed it past the screen edge and the tabs looked deformed.
    // A themed bar is an inset pill: the width loses exactly what the side
    // margins add, so it never overflows, and it keeps its bottom breathing
    // room. The solid bar is edge to edge, as the shell always was.
    const inset = style.borderRadius ? 8 : 0;
    bar.update({
      bgColor: style.bgColor,
      // A themed pill is inset 8px: the width gives back exactly what the
      // margins add, so the rounded corners never sit on the screen edge and
      // nothing overflows.
      width: inset ? `calc(100% - ${inset * 2}px)` : '100%',
      marginLeft: inset,
      marginRight: inset,
      marginBottom: inset,
      paddingLeft: 16,
      paddingRight: 16,
      borderRadius: style.borderRadius ?? 0,
      backdropFilter: style.backdropFilter,
      borderTop: style.border || `1px solid ${tokens.border}`,
      boxShadow: style.boxShadow,
      transition: 'background-color 200ms ease, border-radius 200ms ease',
    });
  };
  paintTheme();
  const offTheme = settings.subscribe(paintTheme);
  bar.onUnmount(() => offTheme());

  paint(getCurrentPath() || '/');
  const unsubscribe = subscribe((_route, _params, _query) => paint(getCurrentPath() || '/'));
  bar.onUnmount(() => unsubscribe());
  return bar;
};

/**
 * The same five tabs as a vertical sidebar for wide screens, in the framework's
 * CollapsibleSideBar: pinned it is the full panel, unpinned it is the floating
 * icon rail (one rounded group, centered).
 */
export const navSidebar = () => {
  let sidebar = null;
  const items = tabs();
  const entries = items.map((item) => {
    const icon = Icon({ name: item.icon, size: 22, color: tokens.textFaint });
    const label = Text({ text: item.label, size: 14, weight: '500', color: tokens.textFaint, lineClamp: 1 });
    // Same hover hint as a drawer button: tinted while the pointer is over it
    // and not selected, in both the expanded sidebar and the narrow rail.
    let active = false;
    const row = Row({
      width: '100%',
      height: 44,
      gap: 12,
      paddingLeft: 16,
      paddingRight: 12,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'flex-start',
      cursor: 'pointer',
      transition: 'background-color 120ms ease, width 200ms ease',
      onHover: (event) => {
        const el = /** @type {HTMLElement} */ (event?.currentTarget);
        if (!active && el) el.style.backgroundColor = tokens.hover;
      },
      onHoverEnd: (event) => {
        const el = /** @type {HTMLElement} */ (event?.currentTarget);
        if (!active && el) el.style.backgroundColor = 'transparent';
      },
      onPress: () => goTo(item.route),
      'aria-label': item.label,
      children: [icon, label],
    });
    return { item, row, icon, label, setActive: (value) => { active = value; } };
  });

  const paint = (path) => {
    entries.forEach(({ item, row, icon, label, setActive }) => {
      const active = item.match(path);
      setActive(active);
      // The active tab is a filled circle with the icon knocked out, like the
      // reference rail; the rest stay plain.
      row.update({ bgColor: active ? tokens.accent : 'transparent' });
      icon.update({ name: item.icon, size: 22, color: active ? tokens.accentInk : tokens.textFaint, fill: active });
      label.update({ color: active ? tokens.text : tokens.textFaint, weight: active ? '600' : '500' });
      if (active) row.setAttribute('aria-current', 'page');
      else row.removeAttribute('aria-current');
    });
  };

  // Theme and palette controls, in their own pills right under the app icon:
  // sun = light, moon = dark, palette = the app's background.
  const themeEntries = [
    { id: 'light', icon: 'light_mode', label: 'Light' },
    { id: 'dark', icon: 'dark_mode', label: 'Dark' },
  ].map((entry) => ({
    ...entry,
    ...railButton(entry.icon, entry.label, () => {
      setTheme(entry.id);
      paintTheme();
    }),
  }));
  const paintTheme = () => {
    const current = getTheme();
    themeEntries.forEach(({ id, iconEl }) => {
      iconEl.update({ color: current === id ? tokens.accent : tokens.textFaint, fill: current === id });
    });
  };
  paintTheme();
  const paletteEntry = railButton('palette', 'BG Color', () => railBackgroundSheet());

  // The app's own mark sits in the top row (the original height), and it is
  // what expands the sidebar with the labels when the rail is collapsed.

  sidebar = CollapsibleSideBar({
    id: 'dr-sidebar',
    header: brandHeader(),
    collapsedHeader: brandMark(),
    widthExpanded: 240,
    widthCollapsed: 72,
    widthMedium: 180,
    // One group with every destination: centered, nothing above or below it.
    railGroups: [
      { items: themeEntries.map((entry) => entry.el), position: 'top' },
      { items: [paletteEntry.el], position: 'top' },
      { items: entries.map((entry) => entry.row), position: 'center' },
    ],
    pinned: settings.get().sidebarPinned !== false,
    railPosition: settings.get().railPosition || 'center',
    railBgColor: tokens.surface2,
    onPinChange: (pinned) => settings.set({ sidebarPinned: pinned }),
  });

  // The sidebar's own dress follows Ajustes → Barra lateral (same presets as
  // the shell): solid, glass (blurred) or rounded.
  const paintNavTheme = () => {
    const theme = settings.get().navTheme || 'glass';
    // In rail mode the pill floats over the page: no panel behind it. Pinned,
    // the sidebar is a real surface and carries the theme.
    const pinned = settings.get().sidebarPinned !== false;
    sidebar.update({
      borderRadius: pinned && theme === 'rounded' ? 24 : 0,
      bgColor: pinned ? (theme === 'glass' ? tokens.glass : tokens.surface) : 'transparent',
      backdropFilter: pinned && theme === 'glass' ? 'blur(16px)' : undefined,
      borderRight: pinned ? `1px solid ${theme === 'glass' ? tokens.glassBorder : tokens.border}` : 'none',
    });
    sidebar.setRailBgColor(theme === 'glass' ? tokens.glass : tokens.surface2);
  };
  paintNavTheme();

  // Collapsed (72 px) only the icons fit: the labels hide, the rows center and
  // the active one becomes a circle. Watching the sidebar's own width covers
  // both the pin toggle and the collapse chevron.
  const layout = (narrow) => {
    [...themeEntries, paletteEntry].forEach(({ el, textEl }) => {
      el.update({
        width: narrow ? 44 : '100%',
        justifyContent: narrow ? 'center' : 'flex-start',
        paddingLeft: narrow ? 0 : 16,
        paddingRight: narrow ? 0 : 12,
        gap: narrow ? 0 : 12,
      });
      textEl.update({ visible: !narrow });
    });
    entries.forEach(({ row, label }) => {
      row.update({
        width: narrow ? 44 : '100%',
        justifyContent: narrow ? 'center' : 'flex-start',
        paddingLeft: narrow ? 0 : 16,
        paddingRight: narrow ? 0 : 12,
        gap: narrow ? 0 : 12,
      });
      label.update({ visible: !narrow });
    });
  };
  const observer = new ResizeObserver(() => {
    const width = sidebar.getBoundingClientRect().width;
    layout(width > 0 && width < 120);
  });
  observer.observe(sidebar);

  paint(getCurrentPath() || '/');
  const unsubscribe = subscribe(() => paint(getCurrentPath() || '/'));
  const offNavTheme = settings.subscribe(paintNavTheme);
  let lastPin = settings.get().sidebarPinned !== false;
  const offSidebar = settings.subscribe(() => {
    const pin = settings.get().sidebarPinned !== false;
    // Only a real change of the pin moves the bar: every other setting (the
    // background, the language) must not collapse a medium rail.
    if (pin !== lastPin) {
      lastPin = pin;
      sidebar.setPinned(pin);
    }
    sidebar.setRailPosition(settings.get().railPosition || 'center');
    // The panel's surface follows the pin: transparent behind a floating rail.
    paintNavTheme();
  });
  sidebar.onUnmount(() => {
    observer.disconnect();
    unsubscribe();
    offNavTheme();
    offSidebar();
  });
  return sidebar;
};

const railButton = (icon, label, onPress) => {
  const iconEl = Icon({ name: icon, size: 22, color: tokens.textFaint });
  const textEl = Text({ text: label, size: 14, weight: '500', color: tokens.textFaint, lineClamp: 1 });
  const el = Row({
    width: '100%',
    height: 44,
    gap: 12,
    paddingLeft: 16,
    paddingRight: 12,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'flex-start',
    cursor: 'pointer',
    'aria-label': label,
    onPress,
    children: [iconEl, textEl],
  });
  // The rail is icons only: the missing text is the hover/focus bubble.
  return { el: Tooltip({ text: label, position: 'right', child: el }), iconEl, textEl };
};

/** The app's backgrounds, as a sheet: the rail's palette button uses it. */
export const railBackgroundSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({ title: 'Fondo', backgroundColor: tokens.surface, content: host });
  const paint = () => {
    host.update({
      children: backgrounds.map((entry) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 12,
          borderRadius: 12,
          bgColor: settings.get().background === entry.id ? tokens.accentSoft : 'transparent',
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ background: entry.id });
            paint();
            sheet.close();
          },
          children: [
            Container({
              width: 32,
              height: 32,
              borderRadius: 12,
              bgColor: entry.id === 'negro' ? backgroundById('negro') : tokens.surface2,
              gradient: entry.gradient || tokens.logoGradient,
            }),
            Text({ text: backgroundLabel(entry.id), size: 16, color: tokens.text, flex: 1 }),
            settings.get().background === entry.id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

/**
 * The app's identity for the sidebar's top row: logo and name while it is
 * expanded, only the logo on the narrow rail.
 */
export const brandHeader = () =>
  Row({
    width: '100%',
    gap: 12,
    paddingLeft: 16,
    alignItems: 'center',
    children: [brandLogo(), Text({ text: 'DR Music', size: 18, weight: '700', color: tokens.text, lineClamp: 1 })],
  });

/** The compact header: the same logo, nothing else. */
export const brandMark = () => Row({ width: '100%', paddingLeft: 16, alignItems: 'center', children: [brandLogo()] });

const brandLogo = () =>
  Container({
    width: 36,
    height: 36,
    borderRadius: 12,
    gradient: tokens.logoGradient,
    alignItems: 'center',
    justifyContent: 'center',
    children: [Icon({ name: 'music_note', size: 22, color: tokens.white })],
  });
