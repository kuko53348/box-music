// ui/navBar.js — the five tabs. The framework's BottomNavigation paints its
// active plate over the whole tab; the Android app paints a small pill behind
// the icon only, so this bar composes the same thing from Containers and
// listens to the router to know which tab is current.
import { Container, Row, Column, Text, Icon, goTo, subscribe, getCurrentPath } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';

const tabs = () => [
  { icon: 'home', label: t('shellHome'), route: '/', match: (path) => path === '/' || path.startsWith('/mix') },
  { icon: 'search', label: t('shellSearch'), route: '/buscar', match: (path) => path.startsWith('/buscar') },
  { icon: 'radio', label: t('shellRadio'), route: '/radio', match: (path) => path.startsWith('/radio') },
  { icon: 'library_music', label: t('shellLibrary'), route: '/biblioteca', match: (path) => path.startsWith('/biblioteca') || path.startsWith('/lista') },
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

  paint(getCurrentPath() || '/');
  const unsubscribe = subscribe((_route, _params, _query) => paint(getCurrentPath() || '/'));
  bar.onUnmount(() => unsubscribe());
  return bar;
};
