// data/native.js — the Capacitor side of the APK. The Android build gets
// yt-dlp from the YtDlp plugin (android/.../YtDlpPlugin.java) instead of the
// Node sidecar, and its downloaded files are served to the WebView through
// Capacitor's local file server.

/** The Capacitor global, or null in a plain browser. @returns {any} */
const capacitor = () => (typeof window !== 'undefined' ? /** @type {any} */ (window).Capacitor : null) || null;

export const nativePlugin = (name) => capacitor()?.Plugins?.[name] || null;

/** The APK's yt-dlp, or null in a browser. */
export const ytDlp = () => nativePlugin('YtDlp');

/** The APK's NewPipe extractor (Kotlin/Java, no Python), or null in a browser. */
export const newPipe = () => nativePlugin('NewPipe');

/** The APK's MediaStore/folder access, or null in a browser. */
export const mediaLibrary = () => nativePlugin('MediaLibrary');

export const isNative = () => Boolean(capacitor()?.isNativePlatform?. ());

/** file:// path -> URL the WebView can play (https://localhost/_capacitor_file_/...). */
export const fileSrc = (path) => capacitor()?.convertFileSrc?. (path) || path;
