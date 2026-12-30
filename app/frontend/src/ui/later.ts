// Parts of the app that are loaded when they are shown (Release AA, D-90).
import { lazy } from 'react';

/** Asks once more for a file of the app that did not arrive: the connection was gone for a moment, or the browser broke off
 *  reading its own stored copy, which it does now and then on a very busy computer. */
export const twice =
  <T>(load: () => Promise<T>) =>
  () =>
    load().catch(() => new Promise((ok) => setTimeout(ok, 400)).then(load));

export const later: typeof lazy = (load) => lazy(twice(load));
