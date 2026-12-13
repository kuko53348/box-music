// data/searchCache.js — the last YouTube (or engine) result page, kept so the
// artist and album screens can be opened from a result row without asking the
// network again. Session-only: it is a cache, not library state.
let items = [];
let at = 0;

export const searchCache = {
  set(list) {
    items = Array.isArray(list) ? list : [];
    at = Date.now();
  },
  get() {
    return items;
  },
  get at() {
    return at;
  },
};
