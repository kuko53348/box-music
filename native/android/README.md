# Puente nativo de yt-dlp (APK)

El APK no puede correr el sidecar de Node (`scripts/engine.mjs`). Estas fuentes
son la mitad nativa del motor: un plugin local de Capacitor sobre
[youtubedl-android](https://github.com/yausername/youtubedl-android), el mismo
motor que usa la app Flutter original.

## Qué hace

`YtDlpPlugin.java` expone a JavaScript (`window.Capacitor.Plugins.YtDlp`):

| método | para qué |
| --- | --- |
| `version()` | versión de yt-dlp instalada |
| `update()` | **OTA**: descarga la última release estable de yt-dlp y limpia la caché |
| `search({ query, limit })` | búsqueda plana (JSON de yt-dlp) |
| `resolve({ id })` | URL de audio reproducible de un video |
| `download({ id, title, artist })` | descarga el audio a `files/downloads/*.m4a` |

El lado web está en `src/data/native.js`, `src/data/youtube.js`,
`src/data/downloads.js` y `src/screens/settings.js`: si el plugin existe se usa
él; si no (navegador), se usa el sidecar o la fuente pública de respaldo.

## Cómo aplicarlo a un proyecto Android generado

1. `npx cap add android` (o `flet-box build android` una vez).
2. Copia `YtDlpPlugin.java` y `MainActivity.java` a
   `android/app/src/main/java/com/fletbox/dr/music/fletbox/`.
3. En `android/build.gradle`, añade `maven { url 'https://jitpack.io' }` a los
   `repositories` de `buildscript` y de `allprojects`.
4. En `android/app/build.gradle`:
   ```groovy
   android {
       packagingOptions { jniLibs { useLegacyPackaging = true } }
   }
   dependencies {
       implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"
       implementation "io.github.junkfood02.youtubedl-android:ffmpeg:0.18.1"
   }
   ```
5. En `android/variables.gradle`: `minSdkVersion = 24` (la librería lo exige).
6. `cd android && ./gradlew assembleDebug`.

Verificado en este repo: `BUILD SUCCESSFUL`, APK en
`android/app/build/outputs/apk/debug/app-debug.apk`.
