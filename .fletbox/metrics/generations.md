# Generations

The log of every `npm run verify` run in this app, newest last. One row per
run: when it happened, whether the gates were green, which gates failed and
which codes they reported.

A **generation** is a run of consecutive failing rows that ends at the first
green one — the rows before it are the corrections that were needed. A green
row that follows a green row is a generation that needed none.

**The north metric** is the share of generations whose *first* run was green:
the code that passed the gate with no correction at all. It is measured by
`npm run metrics`, which also prints the three failures that recurred most
often and the rule each one should belong to. That list is the loop: a code
that keeps coming back and has no rule behind it is a rule that has not been
written yet.

## Gate defects

A code listed here was reported by the gate, not by the code it checked. The
window is the first and the last day it accounts for, so the runs inside it
count as passed and never feed the rule loop: that is the framework's debt,
not a correction this app needed. `Fixed` empty (`—`) means the defect is
still open. A run after `Fixed` counts again — a defect that comes back is
this app's finding until the window is reopened. Remove a row to hand its
findings back.

| Code | Seen | Fixed | Where |
| --- | --- | --- | --- |

| When | Project | Result | Gates | Codes |
| --- | --- | --- | --- | --- |
| 2026-12-13T00:31:25.366Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:05:06.360Z | dr-music-fletbox | ✗ | format, types, structure | FORMAT_NEEDED, TYPE_ERROR, SOURCE_OUTSIDE_ROOT |
| 2026-12-13T01:05:16.631Z | dr-music-fletbox | ✗ | format, types, structure | FORMAT_NEEDED, TYPE_ERROR, SOURCE_OUTSIDE_ROOT |
| 2026-12-13T01:05:22.933Z | dr-music-fletbox | ✗ | types, structure | TYPE_ERROR, SOURCE_OUTSIDE_ROOT |
| 2026-12-13T01:06:49.874Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T01:06:58.768Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:17:55.588Z | dr-music-fletbox | ✗ | format, ui | FORMAT_NEEDED, OFF_SCALE_SPACING, OFF_SCALE_TYPE, SMALL_TAP_TARGET, OFF_SCALE_RADIUS |
| 2026-12-13T01:25:17.946Z | dr-music-fletbox | ✗ | lint, format, types, ui | TRAILING_WS, FORMAT_NEEDED, TYPE_ERROR, OFF_SCALE_SPACING, OFF_SCALE_TYPE, UNLABELED_TOGGLE, UNLABELED_FIELD, RAW_COLOR, SMALL_TAP_TARGET |
| 2026-12-13T01:25:59.724Z | dr-music-fletbox | ✗ | lint, format, types | TRAILING_WS, FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-13T01:27:44.381Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:38:27.017Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:39:17.901Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:44:19.227Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:45:48.099Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:47:35.945Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:49:48.891Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:50:38.229Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:51:30.887Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:52:54.662Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T01:55:35.337Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:16:38.218Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:29:28.525Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:31:20.906Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:38:52.763Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:41:12.257Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T02:41:48.808Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T02:42:14.012Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:48:25.519Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:53:54.948Z | dr-music-fletbox | ✗ | api, ui | UNKNOWN_EXPORT, OFF_SCALE_SPACING |
| 2026-12-13T02:54:05.423Z | dr-music-fletbox | ✗ | api, ui | UNKNOWN_EXPORT, OFF_SCALE_SPACING |
| 2026-12-13T02:54:12.363Z | dr-music-fletbox | ✗ | api, ui | UNKNOWN_EXPORT, OFF_SCALE_SPACING |
| 2026-12-13T02:54:56.355Z | dr-music-fletbox | ✗ | ui | OFF_SCALE_SPACING |
| 2026-12-13T02:55:04.689Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T02:57:19.029Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:15:34.582Z | dr-music-fletbox | ✗ | api, surface | GATE_FAILED |
| 2026-12-13T03:15:39.093Z | dr-music-fletbox | ✗ | api, surface | GATE_FAILED |
| 2026-12-13T03:15:44.808Z | dr-music-fletbox | ✗ | api, surface | GATE_FAILED |
| 2026-12-13T03:16:06.732Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:16:15.689Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:16:41.114Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:17:54.336Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:26:46.227Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:32:00.963Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:36:50.956Z | dr-music-fletbox | ✗ | format, types | FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-13T03:36:57.904Z | dr-music-fletbox | ✗ | format, types | FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-13T03:37:10.385Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:37:57.728Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:40:25.236Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:41:12.254Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T03:49:56.150Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T14:36:12.258Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T14:40:01.901Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T14:58:00.574Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T14:59:21.980Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:01:22.877Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:03:06.076Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:04:41.273Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:05:20.592Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:07:35.527Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:11:54.591Z | dr-music-fletbox | ✗ | format, types | FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-13T15:12:02.935Z | dr-music-fletbox | ✗ | format, types | FORMAT_NEEDED, TYPE_ERROR |
| 2026-12-13T15:12:20.612Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:13:03.756Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:13:44.141Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:14:36.720Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:29:10.858Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T15:29:19.842Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T15:29:40.457Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:31:02.679Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:32:32.110Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:34:12.325Z | dr-music-fletbox | ✗ | ui | OFF_SCALE_SPACING |
| 2026-12-13T15:34:30.305Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:37:04.306Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:41:05.129Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:41:25.305Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:41:57.783Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:50:13.611Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T15:50:21.535Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T15:50:41.565Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:56:21.053Z | dr-music-fletbox | ✗ | format | FORMAT_NEEDED |
| 2026-12-13T15:56:28.127Z | dr-music-fletbox | ✗ | format | FORMAT_NEEDED |
| 2026-12-13T15:56:37.356Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T15:57:41.076Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:01:47.412Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:02:49.305Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:09:51.878Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:11:48.406Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:13:27.655Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:16:29.208Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:18:24.864Z | dr-music-fletbox | ✗ | ui | OFF_SCALE_RADIUS |
| 2026-12-13T16:18:32.552Z | dr-music-fletbox | ✗ | ui | OFF_SCALE_RADIUS |
| 2026-12-13T16:18:42.082Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:20:48.077Z | dr-music-fletbox | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-13T16:20:59.265Z | dr-music-fletbox | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-13T16:21:10.276Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:26:17.110Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:26:42.546Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:27:45.280Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:29:12.606Z | dr-music-fletbox | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-13T16:29:22.016Z | dr-music-fletbox | ✗ | api, types, surface | UNKNOWN_PROP, TYPE_ERROR, INVENTED_PROP |
| 2026-12-13T16:29:35.933Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:30:31.291Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:31:11.173Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:31:44.426Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:33:17.181Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:36:31.009Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:37:24.689Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T16:37:33.060Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T16:38:01.338Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T16:38:11.346Z | dr-music-fletbox | ✗ | types | TYPE_ERROR |
| 2026-12-13T16:38:22.121Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:39:16.269Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:42:30.907Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:43:04.646Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:43:41.350Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:43:50.594Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:44:00.599Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:48:27.568Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:48:37.257Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:48:50.127Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:48:59.448Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:49:26.252Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:50:58.707Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:52:52.031Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:53:42.280Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:53:50.242Z | dr-music-fletbox | ✗ | surface | INVENTED_PROP |
| 2026-12-13T16:54:00.795Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:54:17.230Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:54:41.231Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:55:43.671Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:55:59.498Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:57:08.458Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:57:50.041Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:58:15.140Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T16:59:08.617Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:00:09.293Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:00:43.997Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:02:20.334Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:03:44.251Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:04:50.829Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-13T17:20:06.079Z | dr-music-fletbox | ✓ | — | — |
| 2026-12-14T23:05:35.434Z | box-music | ✓ | — | — |
| 2026-12-15T15:08:58.445Z | box-music | ✗ | types, ui | TYPE_ERROR, OFF_SCALE_SPACING |
| 2026-12-15T15:09:14.409Z | box-music | ✓ | — | — |
