# Image onError receives the DOM Event

**What:** `Image({ onError })` is translated as a DOM `error` listener (translateProps), so the handler gets the `Event`, not the widget. The docs and `ImageProps` type say `(widget: Widget)`, which is wrong; `img.update()` throws.

**Why:** First run of the app reported `img.update is not a function` eight times on `/biblioteca`, once per broken cover URL.

**How to apply:** Hide the image through the event: `event.currentTarget.style.display = 'none'`, leaving the fallback behind it. Do not call `update()` on the argument. (2026-12-12)
