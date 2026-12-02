// Loads index.html's markup into jsdom and runs assets/script.js against it,
// with the browser features jsdom lacks (matchMedia, IntersectionObserver,
// requestAnimationFrame) replaced by stubs each test can drive.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';

const html = readFileSync(resolve(import.meta.dirname, '../index.html'), 'utf8');
const body = html.slice(html.indexOf('<body'), html.lastIndexOf('</body>'));
const bodyInner = body.slice(body.indexOf('>') + 1).replace(/<script[\s\S]*?<\/script>/g, '');

const globalListeners = [];
function removeGlobalListeners() {
  for (const [target, [type, listener, options]] of globalListeners.splice(0)) {
    target.removeEventListener(type, listener, options);
  }
}

/**
 * @param {object} [options]
 * @param {boolean} [options.reducedMotion] what prefers-reduced-motion reports
 * @param {boolean} [options.darkScheme] what prefers-color-scheme: dark reports
 * @param {boolean} [options.intersectionObserver] whether the browser has one
 * @param {Record<string, string>} [options.storage] localStorage before load
 */
export async function loadPage({
  reducedMotion = false,
  darkScheme = false,
  intersectionObserver = true,
  storage = {},
} = {}) {
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('style');
  document.body.className = '';
  document.body.removeAttribute('style');
  document.body.innerHTML = bodyInner;
  localStorage.clear();
  for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);

  const mediaListeners = [];
  const media = {
    '(prefers-reduced-motion: reduce)': reducedMotion,
    '(prefers-color-scheme: dark)': darkScheme,
  };
  const queries = {};
  window.matchMedia = vi.fn((query) => {
    queries[query] ??= {
      get matches() {
        return media[query] ?? false;
      },
      media: query,
      addEventListener: (_type, fn) => mediaListeners.push(fn),
      removeEventListener: () => {},
    };
    return queries[query];
  });

  const frames = [];
  window.requestAnimationFrame = vi.fn((fn) => frames.push(fn));

  const observers = [];
  if (intersectionObserver) {
    window.IntersectionObserver = class {
      constructor(callback, options) {
        this.callback = callback;
        this.options = options;
        this.targets = new Set();
        observers.push(this);
      }
      observe(el) {
        this.targets.add(el);
      }
      unobserve(el) {
        this.targets.delete(el);
      }
      disconnect() {
        this.targets.clear();
      }
    };
  } else {
    delete window.IntersectionObserver;
  }

  // The script listens on document and window, which outlive each load: take
  // the previous load's listeners off so they never see this test's events.
  removeGlobalListeners();
  vi.resetModules();
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (...args) {
    if (this === document || this === window) globalListeners.push([this, args]);
    return add.apply(this, args);
  };
  try {
    await import('../assets/script.js');
  } finally {
    EventTarget.prototype.addEventListener = add;
  }

  return {
    /** Runs the frames queued so far, `times` rounds, at `ts` ms apart. */
    runFrames(times = 1, step = 16) {
      let ts = 0;
      for (let i = 0; i < times; i++) {
        ts += step;
        const batch = frames.splice(0);
        batch.forEach((fn) => fn(ts));
      }
    },
    /** Reports each element as intersecting (or not) to every observer watching it. */
    intersect(el, isIntersecting = true) {
      observers
        .filter((o) => o.targets.has(el))
        .forEach((o) => o.callback([{ target: el, isIntersecting }], o));
    },
    /** Flips prefers-color-scheme and tells the page. */
    setDarkScheme(on) {
      media['(prefers-color-scheme: dark)'] = on;
      mediaListeners.forEach((fn) => fn());
    },
    observers,
  };
}

export const $ = (selector) => document.querySelector(selector);
export const $$ = (selector) => [...document.querySelectorAll(selector)];
export const key = (el, k, init = {}) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
