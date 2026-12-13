// core/emitter.js — a tiny subscription box. Stores use it; screens subscribe
// once and refresh their own host, so no screen ever needs a second render
// engine.
export const createEmitter = () => {
  const listeners = new Set();
  return {
    subscribe(fn) {
      if (typeof fn !== 'function') return () => {};
      listeners.add(fn);
      return () => listeners.delete (fn);
    },
    emit(payload) {
      for (const fn of [...listeners]) {
        try {
          fn(payload);
        } catch (error) {
          console.error('[dr] store listener failed', error);
        }
      }
    },
    clear() {
      listeners.clear();
    },
  };
};
