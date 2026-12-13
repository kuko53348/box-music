# Puente nativo de YouTube (APK)

Estas fuentes son la mitad nativa del motor de YouTube dentro del APK. El lado
web está en `src/data/youtube.js` y `src/data/native.js`.

## NewPipe (por defecto, sin Python)

`NewPipePlugin.java` envuelve [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor)
(Kotlin/Java) como plugin local de Capacitor:

| método | para qué |
| --- | --- |
| `search({ query, limit })` | búsqueda de videos (id, título, canal, duración, miniatura) |
| `stream({ id })` | URL de audio reproducible (prefiere M4A y el mejor bitrate) |

Cuesta ~1,3 MB de APK (medido: 9,0 → 10,0 MB release) y su licencia es GPL-3.0,
la misma del proyecto.

### Cómo aplicarlo a un proyecto Android generado

1. `npm run android:init` (o `flet-box build android` una vez).
2. Copia `NewPipePlugin.java` y `MainActivity.java` junto al `MainActivity`
   generado, en `android/app/src/main/java/com/fletbox/dr/music/fletbox/`.
3. En `android/build.gradle`, añade `maven { url 'https://jitpack.io' }` a los
   `repositories` de `allprojects`.
4. En `android/app/build.gradle`:
   ```groovy
   dependencies {
       implementation "com.github.TeamNewPipe:NewPipeExtractor:v0.27.1"
   }
   ```
5. `npm run android:sync` y compila (`cd android && ./gradlew assembleRelease`).

## yt-dlp (opcional, descarga offline)

`YtDlpPlugin.java` es la otra mitad, para descargar sin servidor:
[youtubedl-android](https://github.com/yausername/youtubedl-android) trae
Python + QuickJS + FFmpeg (~190 MB en 4 ABIs). Solo se instala si quieres
descargas offline en el teléfono; el APK por defecto no lo lleva.

Pasos: los mismos que arriba, pero copiando `YtDlpPlugin.java`, con
`implementation "io.github.junkfood02.youtubedl-android:library:0.18.1"` y
`:ffmpeg:0.18.1`, `minSdkVersion = 24` en `android/variables.gradle` y
`packagingOptions { jniLibs { useLegacyPackaging = true } }`.

Verificado en este repo: `BUILD SUCCESSFUL` con ambos plugins compilando.
