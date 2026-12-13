<p align="center">
  <img src="assets/icon.svg" width="96" height="96" alt="DR Music Free">
</p>

<h1 align="center">DR Music Free · FletBox</h1>

<p align="center">
  Repositorio: <a href="https://github.com/kuko53348/dr-music-fletbox">kuko53348/dr-music-fletbox</a><br>
  Fork de <a href="https://github.com/codigodan/dr-music-android">codigodan/dr-music-android</a>
</p>

DR Music Free es un reproductor de música gratuito, sin anuncios y de código
abierto. Esta versión es el **port a [FletBox](https://github.com/kuko53348/dr-music-fletbox)**
del APK original en Flutter: mismo diseño, mismas pantallas y mismas funciones,
pero en JavaScript vanilla sobre FletBox (cero dependencias de UI, sin build
step de framework).

## Funcionalidades

- **Inicio**: saludo, recomendaciones, mixes y accesos rápidos.
- **Buscar**: Todo · Mi música · YouTube, pestañas de Canciones / Artistas /
  Listas / Álbumes, y detalle de artista y álbum.
- **Radio en vivo** (radio-browser.info): países, géneros, favoritas,
  escuchadas hace poco, emisoras populares, globo 3D/2D y explorador por país.
- **Biblioteca**: me gusta, descargas, música del celular, historial,
  artistas, álbumes, géneros, listas y mixes.
- **Reproduciendo**: portada, título, seek, controles completos, cola,
  temporizador de sueño y variante para radio en vivo.
- **Letra y karaoke**: letra desde LRCLIB, línea activa, karaoke con relleno
  progresivo, cuenta regresiva y controles que se auto-ocultan.
- **Ajustes**: fondos, idioma (es/en/pt), copia de seguridad e importación,
  guía de batería y Acerca de.
- **I18n** generada desde los ARB del original (es/en/pt).
- **PWA** instalable y empaquetable con Capacitor (Android/iOS).

## Stack

- [FletBox](https://github.com/kuko53348/dr-music-fletbox): framework de UI
  declarativo en JavaScript vanilla.
- Sidecar local en Node (`scripts/engine.mjs`, yt-dlp) para YouTube, con
  Invidious como respaldo.
- `radio-browser.info` para radio y `lrclib.net` para letras.
- IndexedDB para archivos locales y descargas.

## Limitaciones en el APK

El motor de YouTube (yt-dlp) es un sidecar de Node: corre en el navegador de
escritorio (`npm run dev`) pero no dentro del APK. En el APK la app usa la
fuente pública de respaldo para buscar y **las descargas no están disponibles**
hasta que exista un puente nativo de yt-dlp (plugin de Capacitor) con su
actualización tipo OTA, como hace la app Flutter original con youtubedl-android.

## Cómo correr

```bash
npm install
npm run dev      # servidor en http://localhost:8000
```

Comandos de verificación del proyecto:

```bash
npm run verify   # parser + todos los gates + tests
npm run check    # gate anti-alucinación de la API de FletBox
npm run ui       # gate de UI limpia: tokens, escala, tap targets, contraste
npm run build    # bundle estático en www/
```

## Comunidad

- Grupo de WhatsApp: https://chat.whatsapp.com/Jqo7fxMOXXj5bcXpVd8SIE

## Desarrolladores

- **Código Dan** ([codigodan](https://github.com/codigodan)): creador de
  DR Music Android, la app Flutter original y todo su diseño.
- **kuko53348** ([kuko53348](https://github.com/kuko53348)): fork y port a
  FletBox (`dr-music-fletbox`), mantenimiento de esta versión web.

## Licencia

GNU GPL-3.0, la misma del proyecto original: puedes usarlo, estudiarlo,
modificarlo y compartirlo siempre que las versiones que distribuyas sigan
siendo GPL-3.0 e incluyan su código fuente.
