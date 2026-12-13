# Memory index

Persistent notes for the AI agent working on `dr-music-fletbox`. One line per entry.
Read this at the start of every session; open the files it points at.

- [Current status](notes/current-status.md) — what is built now, what is verified, what is next: the handover between AIs
- [Project baseline](notes/baseline.md) — template, flet-box version, verified commands
- [Image onError gets the Event](notes/image-onerror-event.md) — hide a broken `<img>` via `event.currentTarget`, never `img.update()`
- [SPA fallback module URLs](notes/spa-fallback-module-url.md) — deep-link smoke tests need an index.html fallback that rewrites the module URLs to absolute
- [Visual parity pixel diff](notes/visual-parity-pixel-diff.md) — screenshot a route at the reference size and diff vs docs/img with a canvas
- [Test playback directly](notes/test-playback-directly.md) — drive `player.playQueue` from the page to get a current track without clicking a row
- [Sidebar rail and pin](notes/sidebar-rail-pin.md) — the wide sidebar is a centered CollapsibleSideBar rail with three widths; Ajustes owns pin and position
