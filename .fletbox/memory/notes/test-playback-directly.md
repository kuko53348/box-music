# Test playback without clicking: drive the player from the page

What: in a puppeteer session against the app (userDataDir fijo, flag onboarded pre-seeded via `import('/src/core/prefs.js')` + `settings.set({ onboarded: true })`), start a track with `const m = await import('/src/data/mixes.js'); const p = await import('/src/data/player.js'); p.player.playQueue(m.buildMixes()[0].tracks, 0, 'songs')`.

Why: the track rows' onPress are hard to hit with synthetic mouse clicks (the clickable parent is not the element whose text matched), so the player store never got a current track and the mini player never appeared.

How to apply: after that call, wait ~2s and dump the DOM (región y>500) to find the mini player card; click an interior point (not the Pausar/Siguiente buttons) and check `location.pathname === '/reproduciendo'`.
