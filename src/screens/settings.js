// screens/settings.js — Ajustes, the battery guide and Acerca de. Same sections
// as the Android app; the build has no native engine, so the YouTube card talks
// to the local sidecar and the backup is a JSON file instead of SAF.
import { Container, Row, Column, Text, Icon, Image, BottomSheet, Button, FilePicker, Modal, Slider, goTo } from 'flet-box';
import { tokens, backgrounds, backgroundById, backgroundLabel } from '../database/themes.js';
import { t } from '../core/i18n.js';
import { library } from '../data/library.js';
import { settings } from '../core/prefs.js';
import { engineHealth } from '../data/youtube.js';
import { nativePlugin, ytDlp } from '../data/native.js';
import { player } from '../data/player.js';
import { EQ_BAND_LABELS, EQ_PRESETS, normalizeBands } from '../data/equalizer.js';
import { sectionTitle, settingRow, groupLabel, iconButton, toggle, toast } from '../ui/components.js';
import { promptName, confirmDialog } from '../ui/sheets.js';

export const APP_VERSION = '1.0.0';

const rowSwitch = (icon, title, subtitle, value, onToggle) =>
  settingRow(icon, title, subtitle, toggle(value, onToggle, title));

const languageName = (code) => ({ es: 'Español', en: 'English', pt: 'Português' }[code] || code);

const backgroundSheet = () => {
  const host = Column({ width: '100%', gap: 8 });
  const sheet = BottomSheet({
    title: t('setBackgroundTitle'),
    backgroundColor: tokens.surface,
    content: Column({ width: '100%', gap: 8, children: [host] }),
  });
  const paint = () => {
    host.update({
      children: backgrounds.map((entry) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 8,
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
              width: 44,
              height: 44,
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

const languageSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({
    title: t('languageTitle'),
    backgroundColor: tokens.surface,
    content: host,
  });
  const paint = () => {
    host.update({
      children: ['system', 'es', 'en', 'pt'].map((code) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ lang: code });
            paint();
            sheet.close();
          },
          children: [
            Text({ text: code === 'system' ? t('languageSystem') : languageName(code), size: 16, color: tokens.text, flex: 1 }),
            settings.get().lang === code ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};


const ICON_PACKS = [
  { id: 'filled', label: 'Rellenos (redondeados)' },
  { id: 'rounded', label: 'Rounded (contorno)' },
  { id: 'rounded-medium', label: 'Rounded Medium (más gruesos)' },
  { id: 'outlined', label: 'Outlined' },
  { id: 'sharp', label: 'Sharp' },
];

const iconPackName = (id) => ICON_PACKS.find((pack) => pack.id === id)?.label || 'Rellenos (redondeados)';

const BAR_THEMES = ['solid', 'glass', 'neon', 'floating', 'bounce', 'spotlight'];

const APP_BAR_THEMES = ['solid', 'glass', 'neon', 'floating'];

const appBarThemeSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({ title: 'Barra superior', backgroundColor: tokens.surface, content: host });
  const paint = () => {
    host.update({
      children: APP_BAR_THEMES.map((id) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ appBarTheme: id });
            paint();
            sheet.close();
          },
          children: [
            Text({ text: id, size: 16, color: tokens.text, flex: 1 }),
            settings.get().appBarTheme === id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

const NAV_THEMES = ['solid', 'glass', 'rounded'];

const navThemeSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({ title: 'Barra lateral', backgroundColor: tokens.surface, content: host });
  const paint = () => {
    host.update({
      children: NAV_THEMES.map((id) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ navTheme: id });
            if (typeof document !== 'undefined') document.body.dataset.nav = id;
            paint();
            sheet.close();
          },
          children: [
            Text({ text: id, size: 16, color: tokens.text, flex: 1 }),
            settings.get().navTheme === id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

const RAIL_POSITIONS = [
  { id: 'top', label: 'Arriba' },
  { id: 'center', label: 'Centro' },
  { id: 'bottom', label: 'Abajo' },
];

const railPositionSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({ title: 'Posición del riel', backgroundColor: tokens.surface, content: host });
  const paint = () => {
    host.update({
      children: RAIL_POSITIONS.map(({ id, label }) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ railPosition: id });
            paint();
            sheet.close();
          },
          children: [
            Text({ text: label, size: 16, color: tokens.text, flex: 1 }),
            settings.get().railPosition === id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

const barThemeSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({ title: 'Barra inferior', backgroundColor: tokens.surface, content: host });
  const paint = () => {
    host.update({
      children: BAR_THEMES.map((id) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ barTheme: id });
            paint();
            sheet.close();
          },
          children: [
            Text({ text: id, size: 16, color: tokens.text, flex: 1 }),
            settings.get().barTheme === id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

const iconPackSheet = () => {
  const host = Column({ width: '100%', gap: 4 });
  const sheet = BottomSheet({
    title: 'Iconos',
    backgroundColor: tokens.surface,
    content: host,
  });
  const paint = () => {
    host.update({
      children: ICON_PACKS.map((pack) =>
        Row({
          width: '100%',
          gap: 12,
          padding: 16,
          alignItems: 'center',
          cursor: 'pointer',
          onPress: () => {
            settings.set({ iconPack: pack.id });
            paint();
            sheet.close();
          },
          children: [
            Icon({ name: 'home', size: 22, color: tokens.text, fill: pack.id === 'filled' ? 'true' : 'false' }),
            Text({ text: pack.label, size: 16, color: tokens.text, flex: 1 }),
            settings.get().iconPack === pack.id ? Icon({ name: 'check', size: 20, color: tokens.accent }) : null,
          ].filter(Boolean),
        }),
      ),
    });
  };
  paint();
  sheet.open();
  return sheet;
};

/* ── backup ──────────────────────────────────────────────────────────────── */

const backupPayload = () => {
  const state = library.get();
  return {
    app: 'dr-music-free',
    version: 1,
    exportedAt: new Date().toISOString(),
    library: {
      likes: state.likes,
      playlists: state.playlists,
      history: state.history,
      stations: state.stations,
      radioRecent: state.radioRecent,
      searches: state.searches,
      downloads: state.downloads,
      counts: state.counts,
      autoGenres: state.autoGenres,
    },
    settings: {
      lang: settings.get().lang,
      name: settings.get().name,
      background: settings.get().background,
      autoplay: settings.get().autoplay,
      lyricsOnline: settings.get().lyricsOnline,
      prefetch: settings.get().prefetch,
      radioCountry: settings.get().radioCountry,
    },
  };
};

const downloadBackup = () => {
  // The framework has no file-download widget, so this is the one place the
  // app builds a Blob and clicks an anchor (same as the framework's Image.save).
  try {
    const data = JSON.stringify(backupPayload());
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    anchor.href = url;
    anchor.download = t('backupFileName', { date });
    anchor.click();
    URL.revokeObjectURL(url);
    const state = library.get();
    toast(
      t('backupSaved', {
        summary: [
          t('backupSumLiked', { count: state.likes.length }),
          t('backupSumPlaylists', { count: state.playlists.length }),
          t('backupSumStations', { count: state.stations.length }),
        ].join(' · '),
      }),
      'success',
    );
  } catch (error) {
    toast(t('backupSaveFailed', { error: String(error?.message || error) }), 'error');
  }
};

const importBackup = (onDone) => {
  const picker = FilePicker({
    label: t('backupImportTileTitle'),
    hint: t('backupImportSubtitle'),
    icon: 'settings_backup_restore',
    accept: 'application/json,.json',
    multiple: false,
    onFiles: async(files) => {
      const file = files?.[0] || null;
      if (!file) return;
      try {
        const payload = JSON.parse(await file.text());
        if (payload?.app !== 'dr-music-free' || !payload.library) throw new Error(t('backupNotBackup'));
        confirmDialog({
          title: t('backupImportTitle'),
          text: t('backupImportBody', { summary: t('backupSumLiked', { count: payload.library.likes?.length || 0 }) }),
          confirmLabel: t('backupImport'),
          onConfirm: () => {
            library.restore(payload.library);
            if (payload.settings) settings.set(payload.settings);
            toast(t('backupImported', { summary: t('backupSumLiked', { count: payload.library.likes?.length || 0 }) }), 'success');
            onDone?. ();
          },
        });
      } catch (error) {
        toast(t('backupImportFailed', { error: String(error?.message || error) }), 'error');
      }
    },
  });
  return picker;
};

/* ── settings ────────────────────────────────────────────────────────────── */

export const SettingsScreen = () => {
  let engine = { up: null, at: 0 };
  const engineHost = Column({ width: '100%', gap: 4 });

  const paintEngine = () => {
    const up = engine.up;
    engineHost.update({
      children: [
        Row({
          width: '100%',
          gap: 8,
          alignItems: 'center',
          children: [
            Icon({ name: up ? 'check_circle' : up === false ? 'error_outline' : 'progress_activity', size: 16, color: up ? tokens.success : up === false ? tokens.warning : tokens.textDim }),
            Text({
              text: up ? t('setAllReady') : up === false ? t('setYtNever') : t('setChecking'),
              size: 12,
              color: up ? tokens.success : tokens.textDim,
            }),
          ],
        }),
        Text({
          text: t('setYtInfo', { when: engine.at ? new Date(engine.at).toLocaleString() : t('setYtNever') }),
          size: 12,
          color: tokens.textDim,
          lineHeight: 1.4,
        }),
      ],
    });
  };

  const updateEngine = () => {
    engine = { up: null, at: 0 };
    paintEngine();
    // In the APK this is the OTA part: yt-dlp downloads its latest release.
    const native = ytDlp();
    if (native) {
      native
        .update()
        .then((result) => {
          engine = { up: Boolean(result?.ok), at: Date.now() };
          paintEngine();
          toast(result?.ok ? t('setAllReady') : t('radioLoadError'), result?.ok ? 'success' : 'warning');
        })
        .catch (() => {
          engine = { up: false, at: Date.now() };
          paintEngine();
          toast(t('radioLoadError'), 'warning');
        });
      return;
    }
    engineHealth(true).then((up) => {
      engine = { up, at: Date.now() };
      paintEngine();
      toast(up ? t('setAllReady') : t('radioLoadError'), up ? 'success' : 'warning');
    });
  };

  paintEngine();
  const nativeEngine = ytDlp();
  if (nativeEngine) {
    nativeEngine
      .version()
      .then((result) => {
        engine = { up: Boolean(result?.ok), at: Date.now() };
        paintEngine();
      })
      .catch (() => {
        engine = { up: false, at: Date.now() };
        paintEngine();
      });
  } else {
    engineHealth().then((up) => {
      engine = { up, at: Date.now() };
      paintEngine();
    });
  }

  const youtubeCard = Container({
    width: '100%',
    bgColor: tokens.surface2,
    borderRadius: 12,
    padding: 16,
    gap: 8,
    children: [
      Text({ text: t('setYtUpdate'), size: 16, weight: '700', color: tokens.text }),
      engineHost,
      settingRow('cloud', t('setInvidiousTitle'), settings.get().invidiousUrl || '', null, () =>
        promptName({
          title: t('setInvidiousTitle'),
          initial: settings.get().invidiousUrl || '',
          hint: t('setInvidiousHint'),
          onDone: (value) => settings.set({ invidiousUrl: String(value || '').trim() }),
        }),
      ),
      Button({ text: t('setYtUpdate'), icon: 'refresh', variant: 'filled', bgColor: tokens.accent, textColor: tokens.accentInk, onPress: updateEngine }),
    ],
  });

  const nameRow = () => {
    const name = String(settings.get().name || '').trim();
    return settingRow('person', t('setNameTitle'), name || t('setNameEmpty'), null, () =>
      promptName({ title: t('setNameTitle'), initial: name, hint: t('setNameHint'), onDone: (value) => settings.set({ name: value }) }),
    );
  };

  // Ecualizador: se pre-renderiza sobre archivos locales/descargados (el
  // elemento de reproducción nunca lleva un grafo WebAudio; ver
  // data/equalizer.js). La sección se repinta al cambiar por ese host.
  const eqHost = Column({ width: '100%', gap: 8, paddingLeft: 16, paddingRight: 16, paddingTop: 8, paddingBottom: 8 });
  const formatBand = (value) => (value > 0 ? `+${value}` : String(value));
  const applyEq = (patch) => {
    settings.set(patch);
    paintEq();
    player.refreshSource();
  };
  const paintEq = () => {
    const current = settings.get();
    if (!current.eqEnabled) {
      eqHost.update({ children: [] });
      return;
    }
    const bands = normalizeBands(current.eqBands);
    // A chip, not an outlined Button: the outlined variant painted its label
    // with the ink colour and vanished on the dark surface.
    const presetButton = (preset) => {
      const active = current.eqPreset === preset.id;
      return Container({
        flex: 1,
        height: 40,
        borderRadius: 999,
        bgColor: active ? tokens.accent : tokens.surface2,
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        onPress: () => applyEq({ eqBands: [...preset.bands], eqPreset: preset.id }),
        children: [Text({ text: preset.label, size: 14, weight: '600', color: active ? tokens.accentInk : tokens.text })],
      });
    };
    const bandRow = (index) => {
      const label = Text({ text: `${formatBand(bands[index])} dB`, size: 12, color: tokens.textDim, width: 52 });
      return Row({
        width: '100%',
        gap: 8,
        alignItems: 'center',
        children: [
          Text({ text: EQ_BAND_LABELS[index], size: 12, color: tokens.textDim, width: 56 }),
          Slider({
            value: bands[index],
            min: -12,
            max: 12,
            step: 1,
            flex: 1,
            color: tokens.accent,
            trackColor: tokens.surface3,
            thumbColor: tokens.white,
            thumbSize: 12,
            onChanged: (value) => label.update({ text: `${formatBand(Math.round(value))} dB` }),
            onChangeEnd: (value) => {
              const next = normalizeBands(settings.get().eqBands);
              next[index] = Math.round(value);
              applyEq({ eqBands: next, eqPreset: 'custom' });
            },
          }),
          label,
        ],
      });
    };
    eqHost.update({
      children: [
        Row({ width: '100%', gap: 8, children: [presetButton(EQ_PRESETS[0]), presetButton(EQ_PRESETS[1])] }),
        Row({ width: '100%', gap: 8, children: [presetButton(EQ_PRESETS[2]), presetButton(EQ_PRESETS[3])] }),
        ...bands.map((_, index) => bandRow(index)),
        Text({
          text: 'Al mover una banda, la pista actual se re-renderiza y sigue donde iba. Los streams de YouTube y la radio suenan siempre sin EQ.',
          size: 12,
          color: tokens.textFaint,
          lineHeight: 1.4,
        }),
      ],
    });
  };
  paintEq();

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 32,
    children: [
      Row({
        width: '100%',
        paddingTop: 16,
        paddingLeft: 16,
        paddingRight: 16,
        children: [Text({ text: t('setTitle'), size: 24, weight: '700', color: tokens.text })],
      }),
      groupLabel('YouTube'),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, children: [youtubeCard] }),
      groupLabel(t('setHeaderBackground')),
      settingRow('battery_charging_full', t('setNoCutsTitle'), t('homeBatteryBody'), null, () => goTo('/ajustes/bateria')),
      groupLabel(t('setHeaderPlayback')),
      rowSwitch('all_inclusive', t('setAutoplayTitle'), t('setAutoplaySubtitle'), settings.get().autoplay, (value) => settings.set({ autoplay: value })),
      rowSwitch('graphic_eq', 'Ecualizador', 'Solo archivos locales y descargados: YouTube y la radio suenan sin EQ', settings.get().eqEnabled, (value) => {
        settings.set({ eqEnabled: value });
        paintEq();
        player.refreshSource();
      }),
      rowSwitch('music_note', t('setAudioOnlyTitle'), t('setAudioOnlySubtitle'), settings.get().audioOnly, (value) => settings.set({ audioOnly: value })),
      eqHost,
      groupLabel(t('setHeaderPerformance')),
      rowSwitch('bolt', t('setPrefetchTitle'), t('setPrefetchSubtitle'), settings.get().prefetch, (value) => settings.set({ prefetch: value })),
      groupLabel(t('setHeaderLyrics')),
      rowSwitch('tags', t('setAutoGenresTitle'), t('setAutoGenresSubtitle'), settings.get().autoGenres, (value) => settings.set({ autoGenres: value })),
      rowSwitch('mic', t('setLyricsTitle'), t('setLyricsSubtitle'), settings.get().lyricsOnline, (value) => settings.set({ lyricsOnline: value })),
      groupLabel(t('setHeaderPersonal')),
      nameRow(),
      settingRow('palette', t('setBackgroundTitle'), backgroundLabel(settings.get().background), null, () => backgroundSheet()),
      settingRow('translate', t('languageTitle'), languageName(settings.get().lang), null, () => languageSheet()),
      settingRow('interests', 'Iconos', iconPackName(settings.get().iconPack), null, () => iconPackSheet()),
      settingRow('tune', 'Barra inferior', settings.get().barTheme || 'solid', null, () => barThemeSheet()),
      settingRow('web_asset', 'Barra superior', settings.get().appBarTheme || 'solid', null, () => appBarThemeSheet()),
      settingRow('view_sidebar', 'Barra lateral', settings.get().navTheme || 'glass', null, () => navThemeSheet()),
      rowSwitch('push_pin', 'Barra lateral fija', 'Apagada: riel de iconos', settings.get().sidebarPinned, (value) => settings.set({ sidebarPinned: value })),
      settingRow('align_vertical_center', 'Posición del riel', RAIL_POSITIONS.find((entry) => entry.id === settings.get().railPosition)?.label || 'Centro', null, () => railPositionSheet()),
      groupLabel(t('setHeaderBackup')),
      settingRow('download', t('backupExportTitle'), t('backupExportSubtitle'), null, downloadBackup),
      Container({ width: '100%', paddingLeft: 16, paddingRight: 16, paddingTop: 8, children: [importBackup(() => goTo('/ajustes'))] }),
      groupLabel(t('setHeaderInfo')),
      settingRow('info', t('setAboutTitle'), t('setAboutSubtitle'), null, () => goTo('/ajustes/acerca')),
      Row({
        width: '100%',
        justifyContent: 'center',
        paddingTop: 24,
        paddingBottom: 24,
        children: [Text({ text: t('aboutVersion', { version: APP_VERSION }), size: 12, color: tokens.textFaint })],
      }),
    ],
  });
};

/* ── battery guide ───────────────────────────────────────────────────────── */

export const BatteryScreen = () => {
  // Each step opens the exact system screen through the native plugin
  // (framework template: MediaLibraryPlugin.open*Settings); without the
  // plugin the button says how to get there by hand.
  const openNative = async(method) => {
    try {
      const plugin = nativePlugin('MediaLibrary');
      if (!plugin?.[method]) throw new Error('unavailable');
      await plugin[method]();
    } catch {
      toast(t('batteryOpenFail'), 'error');
    }
  };

  const step = (icon, title, text, action) =>
    Row({
      width: '100%',
      gap: 12,
      paddingTop: 16,
      paddingBottom: 16,
      paddingLeft: 16,
      paddingRight: 16,
      alignItems: 'flex-start',
      children: [
        Container({
          width: 40,
          height: 40,
          borderRadius: 999,
          bgColor: tokens.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
          children: [Icon({ name: icon, size: 22, color: tokens.accent })],
        }),
        Column({
          flex: 1,
          gap: 8,
          children: [
            Text({ text: title, size: 16, weight: '700', color: tokens.text }),
            Text({ text, size: 14, color: tokens.textDim, lineHeight: 1.5 }),
            action ? Button({ text: action.label, variant: 'outlined', onPress: action.onPress }) : null,
          ].filter(Boolean),
        }),
      ],
    });

  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 24,
    children: [
      Row({
        width: '100%',
        paddingTop: 16,
        paddingBottom: 8,
        paddingLeft: 8,
        paddingRight: 16,
        alignItems: 'center',
        gap: 8,
        children: [
          iconButton('arrow_back', t('commonClose'), () => goTo('/ajustes')),
          Text({ text: t('batteryTitle'), size: 24, weight: '700', color: tokens.text, flex: 1 }),
        ],
      }),
      Container({
        width: '100%',
        paddingLeft: 16,
        paddingRight: 16,
        children: [Text({ text: t('batteryIntroXiaomi', { manufacturer: 'Xiaomi', model: 'HyperOS' }), size: 14, color: tokens.textDim, lineHeight: 1.5 })],
      }),
      step('notifications', t('batteryNotifTitle'), t('batteryNotifText'), { label: t('batterySettings'), onPress: () => openNative('openAppSettings') }),
      step('battery_alert', t('batteryRestrictTitle'), t('batteryRestrictTextXiaomi'), { label: t('batteryRemoveRestriction'), onPress: () => openNative('openBatterySettings') }),
      step('restart_alt', t('batteryAutostartTitle'), t('batteryAutostartText'), { label: t('batteryOpenAutostart'), onPress: () => openNative('openAutostartSettings') }),
      step('lightbulb', t('batteryTip'), t('batteryIntro')),
      Container({
        width: '100%',
        padding: 16,
        children: [Button({ text: t('batteryDone'), fullWidth: true, variant: 'filled', bgColor: tokens.accent, textColor: tokens.accentInk, onPress: () => goTo('/ajustes') })],
      }),
    ],
  });
};

/* ── about ───────────────────────────────────────────────────────────────── */

export const AboutScreen = () => {
  const legalPoints = ['legalPoint1', 'legalPoint2', 'legalPoint3', 'legalPoint4', 'legalPoint5'];
  return Column({
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingBottom: 48,
    children: [
      Row({
        width: '100%',
        paddingTop: 16,
        paddingBottom: 8,
        paddingLeft: 8,
        paddingRight: 16,
        alignItems: 'center',
        gap: 8,
        children: [
          iconButton('arrow_back', t('commonClose'), () => goTo('/ajustes')),
          Text({ text: t('aboutTitle'), size: 24, weight: '700', color: tokens.text, flex: 1 }),
        ],
      }),
      Column({
        width: '100%',
        paddingTop: 16,
        paddingBottom: 24,
        gap: 12,
        alignItems: 'center',
        children: [
          Image({ src: './src/assets/icon-192.png', alt: 'Box Music', width: 72, height: 72, borderRadius: 16 }),
          Text({ text: 'Box Music', size: 24, weight: '700', color: tokens.text }),
          Text({ text: t('aboutVersion', { version: APP_VERSION }), size: 14, color: tokens.textDim }),
          Text({ text: t('aboutMadeBy'), size: 14, color: tokens.textDim, align: 'center', lineHeight: 1.5 }),
          Row({
            gap: 8,
            alignItems: 'center',
            cursor: 'pointer',
            onPress: () => window.open('https://github.com/kuko53348/box-music', '_blank'),
            children: [
              Icon({ name: 'code', size: 18, color: tokens.accent }),
              Text({ text: 'kuko53348 · box-music', size: 14, weight: '600', color: tokens.accent }),
            ],
          }),
          Text({ text: 'FletBox port · fork of codigodan/dr-music-android', size: 12, color: tokens.textFaint, align: 'center' }),
          Row({
            gap: 8,
            alignItems: 'center',
            cursor: 'pointer',
            onPress: () => window.open('https://chat.whatsapp.com/Jqo7fxMOXXj5bcXpVd8SIE?mode=gi_t', '_blank'),
            children: [
              Icon({ name: 'forum', size: 18, color: tokens.accent }),
              Text({ text: 'Grupo de WhatsApp', size: 14, weight: '600', color: tokens.accent }),
            ],
          }),
        ],
      }),
      sectionTitle(t('aboutLicense'), null, { paddingTop: 8, paddingBottom: 8, paddingLeft: 16, paddingRight: 16 }),
      Text({ text: t('aboutLicenseText', { author: 'Código Dan' }), size: 14, color: tokens.textDim, lineHeight: 1.5, paddingLeft: 16, paddingRight: 16 }),
      sectionTitle(t('aboutLegal'), null, { paddingTop: 24, paddingBottom: 8, paddingLeft: 16, paddingRight: 16 }),
      ...legalPoints.map((key) =>
        Row({
          width: '100%',
          gap: 8,
          paddingTop: 4,
          paddingBottom: 4,
          paddingLeft: 16,
          paddingRight: 16,
          alignItems: 'flex-start',
          children: [
            Text({ text: '•', size: 16, color: tokens.textDim }),
            Text({ text: t(key), size: 14, color: tokens.textDim, lineHeight: 1.5, flex: 1 }),
          ],
        }),
      ),
      Container({
        width: '100%',
        paddingTop: 16,
        paddingLeft: 16,
        paddingRight: 16,
        children: [
          Button({
            text: t('updateCheck'),
            icon: 'system_update',
            variant: 'outlined',
            fullWidth: true,
            onPress: () => toast(t('updateNoRepo'), 'normal'),
          }),
        ],
      }),
      Row({
        width: '100%',
        justifyContent: 'center',
        paddingTop: 16,
        children: [
          Text({
            text: t('aboutCode'),
            size: 14,
            color: tokens.accent,
            onPress: () => window.open('https://github.com/kuko53348/box-music', '_blank'),
          }),
        ],
      }),
    ],
  });
};

export { Modal };
