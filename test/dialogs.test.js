import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { $, $$, key, loadPage } from './load-page.js';

// jsdom lays nothing out, so every element would count as hidden to the
// dialog's focus trap; treat elements as laid out unless they are [hidden].
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function () {
    return this.closest('[hidden]') ? null : this.parentElement;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const opener = (id) => $(`[data-modal-open="${id}"]`);
const pageRegions = () => $$('.site-header, main, .site-footer');

describe('dialogs', () => {
  it('opens, makes the page inert and focuses the close button', async () => {
    await loadPage({ reducedMotion: true });
    const dialog = $('#privacyModal');
    opener('privacyModal').focus();
    opener('privacyModal').click();
    expect(dialog.hidden).toBe(false);
    expect(dialog.classList.contains('open')).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');
    expect(pageRegions().every((el) => el.hasAttribute('inert'))).toBe(true);
    expect(document.activeElement).toBe(dialog.querySelector('[data-modal-close]'));

    // Opening the same dialog again changes nothing.
    opener('privacyModal').click();
    expect(dialog.hidden).toBe(false);
  });

  it('closes from its button and returns focus to the trigger', async () => {
    await loadPage({ reducedMotion: true });
    const trigger = opener('termsModal');
    trigger.focus();
    trigger.click();
    $('#termsModal [data-modal-close]').click();
    expect($('#termsModal').hidden).toBe(true);
    expect(pageRegions().some((el) => el.hasAttribute('inert'))).toBe(false);
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on Escape and on a backdrop click, after the transition', async () => {
    vi.useFakeTimers();
    await loadPage();
    const dialog = $('#cookieModal');
    opener('cookieModal').click();
    key(document, 'Escape');
    expect(dialog.classList.contains('open')).toBe(false);
    dialog.dispatchEvent(new Event('transitionend'));
    expect(dialog.hidden).toBe(true);

    opener('cookieModal').click();
    dialog.querySelector('.modal-close').parentElement.click(); // inside: stays open
    expect(dialog.classList.contains('open')).toBe(true);
    dialog.click();
    expect(dialog.classList.contains('open')).toBe(false);
    vi.runAllTimers();
    expect(dialog.hidden).toBe(true);
  });

  it('switches between dialogs and still restores focus to the first trigger', async () => {
    await loadPage({ reducedMotion: true });
    const trigger = opener('termsModal');
    trigger.focus();
    trigger.click();
    $('#termsModal [data-modal-open="privacyModal"]').click();
    expect($('#termsModal').hidden).toBe(true);
    expect($('#privacyModal').hidden).toBe(false);
    key(document, 'Escape');
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    await loadPage({ reducedMotion: true });
    opener('accessibilityModal').click();
    const dialog = $('#accessibilityModal');
    const focusable = $$('#accessibilityModal a[href], #accessibilityModal button');
    const first = focusable[0];
    const last = focusable.at(-1);

    last.focus();
    key(document, 'Tab');
    expect(document.activeElement).toBe(first);

    key(document, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);

    first.focus();
    expect(key(document, 'Tab')).toBe(true); // a normal Tab is left to the browser

    $('#themeToggle').focus();
    key(document, 'Tab');
    expect(document.activeElement).toBe(first);

    expect(key(document, 'a')).toBe(true);
    expect(dialog.hidden).toBe(false);
  });

  it('holds focus when a dialog has nothing to focus', async () => {
    await loadPage({ reducedMotion: true });
    opener('privacyModal').click();
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(null);
    document.activeElement.blur();
    expect(key(document, 'Tab')).toBe(false);
  });

  it('ignores keys when no dialog is open', async () => {
    await loadPage();
    expect(key(document, 'Tab')).toBe(true);
  });
});
