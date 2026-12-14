// ui/components.js — the pieces every screen repeats: a cover that survives a
// broken URL, an icon button with a real 40px target, a track row, section
// titles, empty states and the toast. Screens compose these; no screen paints
// its own ad-hoc button.
import { Container, Row, Column, Text, Icon, Image, Button, SnackBar, goTo } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { formatDuration, artistLabel } from '../core/format.js';
import { library } from '../data/library.js';

/** A filled card: the app's one surface (surface2, 14 radius, hairline border). */
export const surface = (props = {}) =>
  Container({
    bgColor: tokens.surface2,
    border: `1px solid ${tokens.border}`,
    borderRadius: 12,
    ...props,
  });

/** Full-width screen column, capped so a desktop window still reads like a phone. */
export const screen = (children, props = {}) =>
  Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    padding: 16,
    gap: 16,
    ...props,
    children: children.filter(Boolean),
  });

/**
 * 40×40 target, the Fitts floor, with the glyph centred inside.
 * @param {string} name
 * @param {string} label
 * @param {(event?: Event) => void} [onPress]
 * @param {{ active?: boolean, color?: string, size?: number }} [options]
 */
export const iconButton = (name, label, onPress, options = {}) => {
  const { active = false, color, size = 22 } = options;
  const tint = color || (active ? tokens.accent : tokens.textDim);
  return Container({
    width: 40,
    height: 40,
    minWidth: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    bgColor: active ? tokens.accentSoft : 'transparent',
    cursor: 'pointer',
    onPress,
    'aria-label': label,
    child: Icon({ name, size, color: tint }),
  });
};

/**
 * A filled action, sized for a thumb.
 * @param {string} text
 * @param {(event?: Event) => void} [onPress]
 * @param {{ icon?: string, variant?: 'filled' | 'outlined' | 'text', width?: number | string }} [options]
 */
export const primaryButton = (text, onPress, options = {}) => {
  const { icon, variant = 'filled', width } = options;
  return Button({
    text,
    icon,
    onPress,
    variant,
    width,
    height: 44,
    borderRadius: 12,
    bgColor: variant === 'filled' ? tokens.accent : 'transparent',
    textColor: variant === 'filled' ? tokens.accentInk : tokens.accent,
    borderColor: variant === 'filled' ? 'transparent' : tokens.border,
    border: variant === 'filled' ? 'none' : `1px solid ${tokens.border}`,
  });
};

/**
 * `onError` on an Image is a DOM error listener: the first argument is the
 * Event, not the widget. Hiding the element leaves the fallback underneath.
 * @param {any} event
 */
const hideBroken = (event) => {
  const img = event?.currentTarget || event?.target;
  if (img?.style) img.style.display = 'none';
};

/**
 * Album art with a real fallback: the gradient + note stay behind the image, so
 * a 404 (radio favicons are often dead) never paints a broken-file icon.
 */
export const coverArt = (track, size, radius = 10, options = {}) => {
  // `fluid` fills the parent box instead of a fixed square: the player sizes
  // the artwork box from the free space, so the image cannot carry a number.
  const { fluid = false } = options;
  const src = track?.thumbnail || track?.artUri || null;
  const radio = track?.source === 'radio';
  const fallback = Icon({
    name: radio ? 'radio' : 'music_note',
    size: fluid ? 64 : Math.max(16, size * 0.4),
    color: radio ? tokens.white : tokens.textFaint,
  });
  const children = [fallback];
  if (src) {
    children.push(
      Image({
        src,
        alt: '',
        width: fluid ? '100%' : size,
        height: fluid ? '100%' : size,
        fit: 'cover',
        position: 'absolute',
        top: 0,
        left: 0,
        onError: hideBroken,
      }),
    );
  }
  return Container({
    width: fluid ? '100%' : size,
    height: fluid ? '100%' : size,
    minWidth: fluid ? undefined : size,
    borderRadius: radius,
    bgColor: radio ? tokens.accent : undefined,
    gradient: radio ? undefined : tokens.coverGradient,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    children,
  });
};

/** A 2×2 mosaic for a mix/playlist: four covers, or the gradient when empty. */
export const coverGrid = (tracks, size, radius = 10) => {
  const four = [...tracks].slice(0, 4);
  if (!four.length) return coverArt(null, size, radius);
  const cell = size / 2;
  return Container({
    width: size,
    height: size,
    borderRadius: radius,
    overflow: 'hidden',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    children: Array.from({ length: 4 }, (_, index) => {
      const item = four[index];
      if (!item) return Container({ bgColor: tokens.surface2, width: cell, height: cell });
      const src = item.thumbnail || item.artUri;
      return Container({
        width: cell,
        height: cell,
        bgColor: tokens.surface2,
        overflow: 'hidden',
        children: src
          ? [Image({ src, alt: '', width: '100%', height: '100%', fit: 'cover', onError: hideBroken })]
          : [Icon({ name: 'music_note', size: 18, color: tokens.textFaint })],
      });
    }),
  });
};

/** Section title with an optional action on the right. */
export const sectionTitle = (text, action, props = {}) =>
  Row({
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    ...props,
    children: [
      Text({ text, size: 18, weight: '700', color: tokens.text, lineClamp: 1, flex: 1 }),
      action || null,
    ].filter(Boolean),
  });

export const pageTitle = (text, subtitle, action) =>
  Row({
    width: '100%',
    alignItems: 'center',
    gap: 12,
    children: [
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text, size: 24, weight: '700', color: tokens.text, letterSpacing: -0.3 }),
          subtitle ? Text({ text: subtitle, size: 14, color: tokens.textDim, lineHeight: 1.4 }) : null,
        ].filter(Boolean),
      }),
      action || null,
    ].filter(Boolean),
  });

/** The heart every list shares. It repaints itself, never the list. */
const likeButton = (track, { size = 20 } = {}) => {
  const paint = (button) => {
    const liked = library.isLiked(track.id);
    button.update({ children: [Icon({ name: liked ? 'favorite' : 'favorite_border', size, color: liked ? tokens.like : tokens.textDim })] });
  };
  const button = Container({
    width: 40,
    height: 40,
    minWidth: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': t('trackLike'),
    onPress: (event) => {
      event?.stopPropagation?. ();
      const liked = library.toggleLike(track);
      SnackBar({ message: liked ? t('trackLiked') : t('trackUnliked'), type: 'normal', duration: 1600 });
      paint(button);
    },
    children: [Icon({ name: library.isLiked(track.id) ? 'favorite' : 'favorite_border', size, color: library.isLiked(track.id) ? tokens.like : tokens.textDim })],
  });
  return button;
};

/**
 * One track everywhere: library, search, queue. `trailing` is appended after
 * the like button; `onPress` defaults to playing the track alone.
 * @param {any} track
 * @param {{ onPress?: (event?: Event) => void, onLongPress?: (event?: Event) => void, trailing?: any, showLike?: boolean, subtitle?: string, onMenu?: (event?: Event) => void, owned?: boolean, coverSize?: number, selected?: boolean }} [options]
 * `selected`: undefined is a normal row; true/false turns the row into a
 * multi-select row (check mark, tinted ground) whose press toggles instead
 * of playing. `onLongPress` fires after a 450 ms hold that did not turn
 * into a scroll, and consumes that press so the row does not also play.
 *
 * The consumption cannot live only on the tile instance: entering selection
 * mode rebuilds the list, so the release click lands on the NEW tile (whose
 * own flag is clear) and used to uncheck the row the long-press had just
 * checked. A capture-phase document listener therefore swallows the click
 * that closes a long-press gesture, whichever tile is under the finger.
 */
let consumedClickPointer = null;
let consumedClickArmed = false;
const armConsumedClick = (pointerId) => {
  consumedClickPointer = pointerId ?? null;
  consumedClickArmed = true;
};
let consumedClickListenerReady = false;
const ensureConsumedClickListener = () => {
  if (consumedClickListenerReady || typeof document === 'undefined') return;
  consumedClickListenerReady = true;
  document.addEventListener('click', (event) => {
    if (!consumedClickArmed) return;
    if (consumedClickPointer !== null && event.pointerId !== undefined && event.pointerId !== consumedClickPointer) return;
    consumedClickArmed = false;
    consumedClickPointer = null;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?. ();
  }, { capture: true });
};
export const trackTile = (track, options = {}) => {
  const { onPress, onLongPress, trailing, showLike = false, subtitle, onMenu, owned = false, coverSize = 48, selected } = options;
  let longPressTimer = null;
  let longPressStart = null;
  let pressConsumed = false;
  const handlePress = (event) => {
    if (pressConsumed) {
      pressConsumed = false;
      return;
    }
    onPress?. (event);
  };
  const parts = [coverArt(track, coverSize, 8)];
  if (track?.label) parts.push(Text({ text: track.label.toUpperCase(), size: 12, weight: '700', color: tokens.warning }));
  const title = Text({
    text: track.title,
    size: 16,
    weight: '600',
    color: owned ? tokens.accent : tokens.text,
    lineClamp: 1,
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  });
  const metaRow = Row({
    gap: 4,
    alignItems: 'center',
    children: [
      owned ? Icon({ name: 'check_circle', size: 14, color: tokens.accent }) : null,
      Text({
        text: subtitle || artistLabel(track.artist),
        size: 14,
        color: tokens.textDim,
        lineClamp: 1,
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        flex: 1,
      }),
    ].filter(Boolean),
  });
  const right = [];
  if (track.duration) right.push(Text({ text: formatDuration(track.duration), size: 12, color: tokens.textFaint }));
  if (showLike) right.push(likeButton(track));
  if (trailing) right.push(trailing);
  if (onMenu) right.push(iconButton('more_vert', t('trackMoreOptions'), onMenu, { color: tokens.textDim }));
  const tile = Row({
    width: '100%',
    gap: 12,
    paddingTop: 8,
    paddingBottom: 8,
    paddingLeft: 16,
    paddingRight: 8,
    alignItems: 'center',
    cursor: 'pointer',
    onPress: handlePress,
    bgColor: selected ? tokens.accentSoft : 'transparent',
    children: [
      selected !== undefined
        ? Icon({ name: selected ? 'check_circle' : 'radio_button_unchecked', size: 22, color: selected ? tokens.accent : tokens.textFaint })
        : null,
      ...parts.slice(0, 1),
      Column({ flex: 1, gap: 4, children: [title, metaRow] }),
      Row({ gap: 0, alignItems: 'center', children: right }),
    ].filter(Boolean),
  });

  if (onLongPress) {
    ensureConsumedClickListener();
    const clearLongPress = () => {
      if (longPressTimer) clearTimeout(longPressTimer);
      longPressTimer = null;
      longPressStart = null;
    };
    tile.addEventListener('pointerdown', (event) => {
      longPressStart = { x: event.clientX, y: event.clientY };
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (!tile.isConnected) return;
        pressConsumed = true;
        armConsumedClick(event.pointerId);
        onLongPress(event);
      }, 450);
    });
    tile.addEventListener('pointermove', (event) => {
      if (!longPressTimer || !longPressStart) return;
      if (Math.hypot(event.clientX - longPressStart.x, event.clientY - longPressStart.y) > 10) clearLongPress();
    });
    tile.addEventListener('pointerup', clearLongPress);
    tile.addEventListener('pointercancel', clearLongPress);
  }
  return tile;
};

/**
 * The bar while a list is in multi-select mode: how many are picked and what
 * can be done with them (play, add to a playlist, favorite, or cancel).
 * Labels are literal Spanish on purpose, like the settings rows that were
 * added without locale keys.
 */
export const selectionActionBar = ({ count, onPlay, onPlaylist, onFavorite, onCancel }) =>
  Container({
    width: '100%',
    paddingLeft: 8,
    paddingRight: 8,
    paddingTop: 8,
    paddingBottom: 8,
    bgColor: tokens.surface2,
    borderRadius: 12,
    children: [
      Row({
        width: '100%',
        gap: 4,
        alignItems: 'center',
        children: [
          iconButton('close', 'Cancelar selección', onCancel),
          Text({ text: String(count), size: 16, weight: '700', color: tokens.text }),
          Container({ flex: 1 }),
          iconButton('play_arrow', 'Reproducir selección', onPlay),
          iconButton('playlist_add', 'Añadir a una lista', onPlaylist),
          iconButton('favorite', 'Añadir a favoritos', onFavorite),
        ],
      }),
    ],
  });

/** A 124px card in a horizontal row ("Escuchadas hace poco"). */
export const cardTile = (track, onPress, size = 124) =>
  Column({
    width: size,
    gap: 8,
    cursor: 'pointer',
    onPress,
    children: [
      coverArt(track, size, 10),
      Text({
        text: track.title,
        size: 14,
        weight: '600',
        color: tokens.text,
        lineClamp: 1,
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }),
      Text({
        text: artistLabel(track.artist),
        size: 12,
        color: tokens.textDim,
        lineClamp: 1,
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }),
    ],
  });

/** A 144px mix card ("Tus mixes"): mosaic cover, bold title, faint subtitle. */
export const mixTile = (mix, onPress, size = 144) =>
  Column({
    width: size,
    gap: 8,
    cursor: 'pointer',
    onPress,
    children: [
      coverGrid(mix.tracks || [], size, 10),
      Text({
        text: mix.title,
        size: 14,
        weight: '700',
        color: tokens.text,
        lineClamp: 1,
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }),
      Text({
        text: mix.subtitle || t('collAutoList'),
        size: 12,
        color: tokens.textDim,
        lineClamp: 1,
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
      }),
    ],
  });

/** Empty states say what to do next, not only that there is nothing. */
export const emptyState = (icon, title, text, action) =>
  Column({
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 32,
    children: [
      Icon({ name: icon, size: 44, color: tokens.textFaint }),
      Text({ text: title, size: 18, weight: '700', color: tokens.text, align: 'center' }),
      text ? Text({ text, size: 14, color: tokens.textDim, align: 'center', lineHeight: 1.5 }) : null,
      action || null,
    ].filter(Boolean),
  });

/** A labelled row for settings. */
/**
 * The switch of Ajustes: a 40×22 track with an 18px knob, composed from
 * Container because the framework `Switch` paints its label beside the track
 * and these rows already say the label on the left.
 */
export const toggle = (value, onChange, label) => {
  // The knob slides with translateX + a CSS transition; justifyContent only
  // swaps it instantly, which is why the switch "jumped" with no animation.
  const knob = Container({
    // 26 − 2 border − 2×4 padding = 16: the knob fits exactly and stays centered.
    width: 16,
    height: 16,
    borderRadius: 999,
    transition: 'transform 160ms ease, background-color 160ms ease',
  });
  const track = Container({
    width: 40,
    height: 26,
    padding: 4,
    borderRadius: 999,
    transition: 'background-color 160ms ease, border-color 160ms ease',
    children: [knob],
  });
  let on = Boolean(value);
  const control = Container({
    width: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    'aria-label': label,
    onPress: () => {
      on = !on;
      paint();
      onChange(on);
    },
    children: [track],
  });
  const paint = () => {
    track.update({
      bgColor: on ? tokens.accent : tokens.surface3,
      border: `1px solid ${on ? tokens.accent : tokens.border}`,
      justifyContent: 'flex-start',
    });
    knob.update({
      bgColor: on ? tokens.accentInk : tokens.textDim,
      transform: on ? 'translateX(14px)' : 'translateX(0)',
    });
    control.setAttribute('aria-checked', on ? 'true' : 'false');
    control.setAttribute('role', 'switch');
  };
  paint();
  return control;
};

export const settingRow = (icon, title, subtitle, control, onPress) =>
  Row({
    width: '100%',
    gap: 12,
    paddingTop: 12,
    paddingBottom: 12,
    paddingLeft: 16,
    paddingRight: 16,
    alignItems: 'center',
    cursor: onPress ? 'pointer' : 'default',
    onPress,
    children: [
      Icon({ name: icon, size: 22, color: tokens.textDim }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: title, size: 16, weight: '500', color: tokens.text }),
          subtitle ? Text({ text: subtitle, size: 14, color: tokens.textDim, lineHeight: 1.4 }) : null,
        ].filter(Boolean),
      }),
      control || (onPress ? Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }) : null),
    ].filter(Boolean),
  });

/** The section label inside settings (small, uppercase, faint). */
export const groupLabel = (text) =>
  Text({
    text: text.toUpperCase(),
    size: 12,
    weight: '700',
    letterSpacing: 1,
    color: tokens.textFaint,
    paddingTop: 16,
    paddingBottom: 4,
    paddingLeft: 16,
  });

/** The accent banner of Inicio ("Evita que la música se corte"). */
export const banner = (icon, title, text, onPress) =>
  Row({
    width: '100%',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    bgColor: tokens.accentSoft,
    alignItems: 'center',
    cursor: onPress ? 'pointer' : 'default',
    onPress,
    children: [
      Icon({ name: icon, size: 22, color: tokens.accent }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: title, size: 16, weight: '700', color: tokens.text }),
          Text({ text, size: 14, color: tokens.textDim, lineHeight: 1.4 }),
        ],
      }),
      onPress ? Icon({ name: 'chevron_right', size: 20, color: tokens.textDim }) : null,
    ].filter(Boolean),
  });

/** A filter/tab pill: selected is accent with dark ink, rest outlined. */
export const pill = (label, active, onPress, icon) => {
  const chip = Container({
    paddingLeft: active ? 14 : 16,
    paddingRight: 16,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    bgColor: active ? tokens.accent : tokens.surface2,
    cursor: 'pointer',
    onPress,
    'aria-label': label,
    children: [
      Row({
        gap: 8,
        alignItems: 'center',
        children: [
          icon ? Icon({ name: icon, size: 18, color: active ? tokens.accentInk : tokens.textDim }) : null,
          Text({ text: label, size: 14, weight: '600', color: active ? tokens.accentInk : tokens.textDim, lineClamp: 1 }),
        ].filter(Boolean),
      }),
    ],
  });
  return chip;
};

/** A text tab with the accent underline ("Canciones Artistas Listas Álbumes"). */
export const tab = (label, active, onPress) =>
  Column({
    gap: 8,
    cursor: 'pointer',
    onPress,
    'aria-label': label,
    children: [
      Text({ text: label, size: 16, weight: active ? '700' : '500', color: active ? tokens.accent : tokens.textDim }),
      Container({
        width: '100%',
        height: 2,
        borderRadius: 4,
        bgColor: active ? tokens.accent : 'transparent',
      }),
    ],
  });

/** The 3-dot action of a search result. */
export const menuButton = (onPress) => iconButton('more_vert', t('trackMoreOptions'), onPress, { color: tokens.textDim });

/** A horizontal row that scrolls sideways instead of wrapping. */
export const hScroll = (children, gap = 12) =>
  Container({
    width: '100%',
    overflowX: 'auto',
    overflowY: 'hidden',
    children: [
      Row({
        gap,
        paddingLeft: 16,
        paddingRight: 16,
        alignItems: 'flex-start',
        children: children.filter(Boolean),
      }),
    ],
  });

/** The 2-column genre grid of Inicio (2.3 ratio like the Android grid). */
export const genreTile = (label, gradient, onPress) =>
  Container({
    width: '100%',
    height: 66,
    borderRadius: 12,
    gradient,
    padding: 12,
    alignItems: 'flex-end',
    cursor: 'pointer',
    onPress,
    'aria-label': label,
    children: [Text({ text: label, size: 16, weight: '700', color: tokens.white, lineClamp: 1 })],
  });

export const browseTile = (title, subtitle, icon, onPress) =>
  Row({
    width: '100%',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    bgColor: tokens.surface2,
    alignItems: 'center',
    cursor: 'pointer',
    onPress,
    children: [
      Container({
        width: 44,
        height: 44,
        borderRadius: 12,
        gradient: tokens.logoGradient,
        alignItems: 'center',
        justifyContent: 'center',
        children: [Icon({ name: icon, size: 22, color: tokens.white })],
      }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: title, size: 16, weight: '600', color: tokens.text, lineClamp: 1 }),
          subtitle ? Text({ text: subtitle, size: 14, color: tokens.textDim, lineClamp: 1 }) : null,
        ].filter(Boolean),
      }),
      Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
    ].filter(Boolean),
  });

/**
 * @param {string} message
 * @param {'normal' | 'success' | 'warning' | 'error' | 'info'} [type]
 */
export const toast = (message, type = 'normal') => SnackBar({ message, type, duration: 2600 });

/** A quiet row: icon, label, optional value, chevron. */
export const linkRow = (icon, label, onPress, value) =>
  Row({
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
      Icon({ name: icon, size: 22, color: tokens.textDim }),
      Text({ text: label, size: 16, weight: '600', color: tokens.text, flex: 1 }),
      value ? Text({ text: value, size: 14, color: tokens.textFaint }) : null,
      Icon({ name: 'chevron_right', size: 20, color: tokens.textFaint }),
    ].filter(Boolean),
  });

export { tokens, goTo };
