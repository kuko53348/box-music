# SPA test server: deep links need the index.html fallback to rewrite module URLs

What: a plain `python3 -m http.server` cannot serve this app on deep links
(`/biblioteca/megusta`): the document is index.html but the relative
`src="src/app.js"` and the import map resolve against the route path, so the
module script gets HTML as its MIME type and the app never boots.

Why: the router mode needs the real document URL to keep the route; the module
URLs are relative on purpose.

How to apply: when a route smoke test needs direct URLs, serve a tiny Node
static server that answers unknown paths with index.html after rewriting
`src="src/app.js"` → `src="/src/app.js"` and the import map entry to an
absolute URL. Or navigate with clicks instead of direct URLs.
