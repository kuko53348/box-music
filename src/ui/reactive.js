// ui/reactive.js — the app's one repaint helper. A screen hands `build` to a
// host container; the host paints once and repaints only when one of the
// stores it named emits. Subscriptions die with the host, so navigating away
// never leaves a listener behind.
import { Container } from 'flet-box';

/**
 * @param {() => any[]} build
 * @param {{ stores?: any[], host?: any, filter?: () => boolean, props?: Record<string, any> }} [options]
 * @returns {any}
 */
export const reactive = (build, options = {}) => {
  const { stores = [], host, filter, props = {} } = options;
  const root =
    host ||
    Container({
      width: '100%',
      ...props,
    });

  let offs = [];
  const paint = () => {
    try {
      root.update({ children: build() });
    } catch (error) {
      console.error('[dr] render failed', error);
    }
  };

  root.onMount(() => {
    paint();
    offs = stores.map((store) =>
      store.subscribe(() => {
        if (!filter || filter()) paint();
      }),
    );
  });

  root.onUnmount(() => {
    offs.forEach((off) => off());
    offs = [];
  });

  paint();
  return root;
};
