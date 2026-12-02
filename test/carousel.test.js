import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { $$, loadPage } from './load-page.js';

const CARD = 100; // each card's width, in this fake layout

// jsdom lays nothing out and ignores scrolling, so give the carousels a
// layout: cards side by side, CARD px apart, and a scrollLeft that sticks.
const scroll = new WeakMap();
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function () {
    return this.parentElement?.classList.contains('tcarousel-track')
      ? [...this.parentElement.children].indexOf(this) * CARD
      : 0;
  });
  Object.defineProperty(Element.prototype, 'scrollLeft', {
    configurable: true,
    get() {
      return scroll.get(this) ?? 0;
    },
    set(value) {
      scroll.set(this, value);
    },
  });
  Element.prototype.scrollBy = vi.fn(function ({ left }) {
    this.scrollLeft += left;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const carousels = () =>
  $$('.tcarousel').map((wrap) => {
    const viewport = wrap.querySelector('.tcarousel-viewport');
    const track = wrap.querySelector('.tcarousel-track');
    const count = track.querySelectorAll(':scope > :not([aria-hidden])').length;
    return { wrap, viewport, track, count, set: count * CARD };
  });
const pointer = (el, type, init) =>
  el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), init));

describe('carousels', () => {
  it('copies the cards twice, hidden from assistive tech, and starts in the middle', async () => {
    await loadPage();
    for (const { track, viewport, count, set } of carousels()) {
      expect(track.children).toHaveLength(count * 3);
      const clones = [...track.children].slice(count);
      expect(clones.every((c) => c.getAttribute('aria-hidden') === 'true' && c.hasAttribute('inert'))).toBe(true);
      expect(clones.flatMap((c) => [...c.querySelectorAll('a, button')]).every((el) => el.tabIndex === -1)).toBe(true);
      expect(viewport.scrollLeft).toBe(set);
    }
  });

  it('drifts on its own and loops back into the middle copy', async () => {
    const page = await loadPage();
    const [{ viewport, set }] = carousels();
    page.runFrames(3);
    expect(viewport.scrollLeft).toBe(set + 3);
    page.runFrames(set);
    expect(viewport.scrollLeft).toBeGreaterThanOrEqual(set);
    expect(viewport.scrollLeft).toBeLessThan(2 * set);
  });

  it('pauses on hover and focus, and resumes after', async () => {
    const page = await loadPage();
    const [{ wrap, viewport, set }] = carousels();
    wrap.dispatchEvent(new Event('mouseenter'));
    page.runFrames(5);
    expect(viewport.scrollLeft).toBe(set);
    wrap.dispatchEvent(new Event('mouseleave'));
    viewport.dispatchEvent(new Event('focusin'));
    page.runFrames(5);
    expect(viewport.scrollLeft).toBe(set);
    viewport.dispatchEvent(new Event('focusout'));
    page.runFrames(1);
    expect(viewport.scrollLeft).toBe(set + 1);
  });

  it('has a Pause button that stops and restarts the motion', async () => {
    const page = await loadPage();
    const [{ wrap, viewport, set }] = carousels();
    const button = wrap.querySelector('[data-carousel-toggle]');
    const label = button.querySelector('[data-carousel-toggle-label]');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(label.textContent).toBe('Pause event photos');

    button.click();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(label.textContent).toBe('Play event photos');
    page.runFrames(5);
    expect(viewport.scrollLeft).toBe(set);

    button.click();
    page.runFrames(1);
    expect(viewport.scrollLeft).toBe(set + 1);
  });

  it('starts paused with reduced motion', async () => {
    const page = await loadPage({ reducedMotion: true });
    const [{ wrap, viewport, set }] = carousels();
    expect(wrap.querySelector('[data-carousel-toggle]').getAttribute('aria-pressed')).toBe('true');
    page.runFrames(5);
    expect(viewport.scrollLeft).toBe(set);
  });

  it('yields to wheel and touch scrolling for a moment', async () => {
    vi.useFakeTimers();
    const page = await loadPage();
    const [{ viewport, set }] = carousels();
    for (const type of ['wheel', 'touchstart', 'touchmove']) {
      viewport.dispatchEvent(new Event(type));
      page.runFrames(2);
      expect(viewport.scrollLeft).toBe(set);
    }
    vi.advanceTimersByTime(3000);
    page.runFrames(1);
    expect(viewport.scrollLeft).toBe(set + 1);
  });

  it('wraps a manual scroll back into the middle copy', async () => {
    await loadPage();
    const [{ viewport, set }] = carousels();
    viewport.scrollLeft = 2 * set + 10;
    viewport.dispatchEvent(new Event('scroll'));
    expect(viewport.scrollLeft).toBe(set + 10);
    viewport.scrollLeft = 10;
    viewport.dispatchEvent(new Event('scroll'));
    expect(viewport.scrollLeft).toBe(set + 10);
  });

  it('can be dragged with a mouse, wrapping mid-drag', async () => {
    await loadPage();
    const [{ viewport, set }] = carousels();
    viewport.setPointerCapture = vi.fn(() => {
      throw new Error('no pointer');
    });
    viewport.releasePointerCapture = vi.fn();

    pointer(viewport, 'pointermove', { clientX: 0 }); // not dragging yet
    pointer(viewport, 'pointerdown', { pointerType: 'touch', clientX: 0 });
    expect(viewport.classList.contains('dragging')).toBe(false);

    pointer(viewport, 'pointerdown', { pointerType: 'mouse', clientX: 500, pointerId: 1 });
    expect(viewport.classList.contains('dragging')).toBe(true);
    pointer(viewport, 'pointermove', { clientX: 450 });
    expect(viewport.scrollLeft).toBe(set + 50);
    pointer(viewport, 'pointermove', { clientX: 500 - set - 20 });
    expect(viewport.scrollLeft).toBe(set + 20);
    // The anchor moved back by a set, so a small move right wraps forwards.
    pointer(viewport, 'pointermove', { clientX: 540 });
    expect(viewport.scrollLeft).toBe(set - 40);
    pointer(viewport, 'pointerup', { pointerId: 1 });
    expect(viewport.classList.contains('dragging')).toBe(false);
    expect(viewport.releasePointerCapture).toHaveBeenCalledWith(1);
    pointer(viewport, 'pointercancel', {});

    const drag = new Event('dragstart', { cancelable: true });
    viewport.dispatchEvent(drag);
    expect(drag.defaultPrevented).toBe(true);
  });

  it('moves by about one card from the arrows', async () => {
    vi.useFakeTimers();
    await loadPage();
    const [{ wrap, viewport, set }] = carousels();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ width: 300 });
    wrap.querySelector('.tcarousel-prev').click();
    expect(viewport.scrollLeft).toBe(set + 322);
    wrap.querySelector('.tcarousel-next').click();
    expect(viewport.scrollLeft).toBe(set);
    vi.runAllTimers();
  });

  it('jumps without smoothing with reduced motion', async () => {
    vi.useFakeTimers();
    await loadPage({ reducedMotion: true });
    const [{ wrap, viewport }] = carousels();
    wrap.querySelector('.tcarousel-next').click();
    expect(viewport.scrollBy).toHaveBeenCalledWith({ left: expect.any(Number), behavior: 'auto' });
    vi.runAllTimers();
  });
});

describe('carousels without a layout', () => {
  it('copes with an empty track or no width', async () => {
    vi.restoreAllMocks(); // every card at offsetLeft 0: no loop width
    const page = await loadPage();
    const { viewport } = carousels()[0];
    expect(viewport.scrollLeft).toBe(0);
    page.runFrames(2);
    viewport.dispatchEvent(new Event('scroll'));
    expect(viewport.scrollLeft).toBe(2);
    pointer(viewport, 'pointerdown', { pointerType: 'mouse', clientX: 10 });
    pointer(viewport, 'pointermove', { clientX: 0 });
    expect(viewport.scrollLeft).toBe(12);
  });
});

describe('equipment tabs', () => {
  const tabs = () => $$('[data-equip-tabs] [role="tab"]');
  const selected = () => tabs().findIndex((t) => t.getAttribute('aria-selected') === 'true');
  const panelShown = (tab) => !document.getElementById(tab.getAttribute('aria-controls')).hidden;
  const press = (el, key) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  it('selects on click and shows only that panel', async () => {
    await loadPage();
    const all = tabs();
    all[2].click();
    expect(selected()).toBe(2);
    expect(document.activeElement).toBe(all[2]);
    expect(all.map(panelShown)).toEqual(all.map((_, i) => i === 2));
    expect(all.map((t) => t.tabIndex)).toEqual(all.map((_, i) => (i === 2 ? 0 : -1)));
  });

  it('follows the arrow, Home and End keys, wrapping round', async () => {
    await loadPage();
    const all = tabs();
    const last = all.length - 1;
    all[0].focus();
    press(all[0], 'ArrowLeft');
    expect(selected()).toBe(last);
    press(all[last], 'ArrowRight');
    expect(selected()).toBe(0);
    press(all[0], 'ArrowDown');
    expect(selected()).toBe(1);
    press(all[1], 'ArrowUp');
    expect(selected()).toBe(0);
    press(all[0], 'End');
    expect(selected()).toBe(last);
    press(all[last], 'Home');
    expect(selected()).toBe(0);
    expect(press(all[0], 'x')).toBe(true);
  });

  it('selects on hover unless a tab has keyboard focus', async () => {
    await loadPage();
    const all = tabs();
    all[3].dispatchEvent(new Event('mouseenter'));
    expect(selected()).toBe(3);
    all[1].focus();
    all[4].dispatchEvent(new Event('mouseenter'));
    expect(selected()).toBe(3);
  });
});
