// ui/sheets.js — the two panels a track needs: "add to a playlist" and "name a
// new playlist". They are controllers: created hidden, opened by the action
// that needs them, destroyed by their own close.
import { BottomSheet, Modal, Column, Row, Text, Icon, Button, Input } from 'flet-box';
import { tokens } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { library } from '../data/library.js';
import { toast } from './components.js';

const playlistRow = (playlist, onPick) =>
  Row({
    width: '100%',
    gap: 12,
    padding: 12,
    alignItems: 'center',
    borderRadius: 8,
    cursor: 'pointer',
    onPress: () => onPick(playlist),
    children: [
      Icon({ name: 'queue_music', size: 24, color: tokens.accent }),
      Column({
        flex: 1,
        gap: 4,
        children: [
          Text({ text: playlist.name, size: 16, weight: '600', color: tokens.text }),
          Text({ text: `${playlist.tracks.length}`, size: 12, color: tokens.textSecondary }),
        ],
      }),
      Icon({ name: 'chevron_right', size: 24, color: tokens.textDisabled }),
    ],
  });

/** Asks for a name and creates a playlist with `tracks` (one or many). */
export const newPlaylistSheet = (tracks = []) => {
  const list = Array.isArray(tracks) ? tracks : [tracks];
  let name = '';
  const input = Input({
    label: t('playlistNameHint'),
    placeholder: t('playlistNameHint'),
    fullWidth: true,
    variant: 'outlined',
    onChange: (value) => {
      name = value;
    },
    onEnter: (value) => create(value),
  });
  const create = (value) => {
    const playlist = library.createPlaylist(value || t('playlistNew'), list);
    toast(t('playlistAddedMany', { count: list.length, name: playlist.name }), 'success');
    modal.close();
  };
  const modal = Modal({
    title: t('playlistNew'),
    content: input,
    actions: [
      Button({ text: t('commonCancel'), variant: 'text', onPress: () => modal.close() }),
      Button({ text: t('commonCreate'), variant: 'filled', onPress: () => create(name) }),
    ],
    closeOnOverlayClick: true,
  });
  modal.open();
  return modal;
};

/** Lists the reader's playlists; picking one appends the track(s). */
export const addToPlaylistSheet = (tracks) => {
  const list = Array.isArray(tracks) ? tracks : [tracks];
  const playlists = library.get().playlists;
  const content = Column({
    width: '100%',
    gap: 4,
    children: playlists.length
      ? playlists.map((playlist) =>
          playlistRow(playlist, (picked) => {
            const added = library.addToPlaylist(picked.id, list);
            sheet.close();
            if (added) toast(t('playlistAddedMany', { count: added, name: picked.name }), 'success');
            else toast(t('playlistAlreadyIn', { name: picked.name }), 'normal');
          }),
        )
      : [Text({ text: t('libListsEmpty'), size: 14, color: tokens.textSecondary })],
  });
  const sheet = BottomSheet({
    title: t('playlistAddTitle'),
    content,
    actions: [
      Button({
        text: t('playlistNew'),
        icon: 'add',
        variant: 'text',
        onPress: () => {
          sheet.close();
          newPlaylistSheet(list);
        },
      }),
    ],
  });
  sheet.open();
  return sheet;
};

/** Asks for a name and returns it through the callback (rename, genre, etc.). */
export const promptName = ({ title, initial = '', hint, onDone, action = t('commonSave') }) => {
  let value = initial;
  const input = Input({
    value: initial,
    label: hint || t('playlistNameHint'),
    placeholder: hint || t('playlistNameHint'),
    fullWidth: true,
    variant: 'outlined',
    onChange: (text) => {
      value = text;
    },
  });
  const modal = Modal({
    title,
    content: input,
    actions: [
      Button({ text: t('commonCancel'), variant: 'text', onPress: () => modal.close() }),
      Button({
        text: action,
        variant: 'filled',
        onPress: () => {
          const text = String(value || '').trim();
          if (!text) return;
          modal.close();
          onDone(text);
        },
      }),
    ],
  });
  modal.open();
  return modal;
};

/** Generic confirm dialog. Resolves through the callback, not a Promise. */
export const confirmDialog = ({ title, text, confirmLabel = t('commonDelete'), onConfirm }) => {
  const modal = Modal({
    title,
    content: Text({ text, size: 16, color: tokens.textSecondary, lineHeight: 1.5 }),
    actions: [
      Button({ text: t('commonCancel'), variant: 'text', onPress: () => modal.close() }),
      Button({
        text: confirmLabel,
        variant: 'filled',
        bgColor: tokens.danger,
        textColor: tokens.white,
        onPress: () => {
          modal.close();
          onConfirm();
        },
      }),
    ],
  });
  modal.open();
  return modal;
};
