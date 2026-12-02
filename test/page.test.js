import { afterEach, describe, expect, it, vi } from 'vitest';
import { $, $$, key, loadPage } from './load-page.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('theme', () => {
  it('follows the system preference by default', async () => {
    await loadPage({ darkScheme: true });
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect($('#themeToggle').dataset.mode).toBe('system');
    expect($('#themeToggle').getAttribute('aria-label')).toContain('System');
  });

  it('cycles light, dark, system and remembers the choice', async () => {
    await loadPage({ storage: { 'bc-theme': 'light' } });
    const toggle = $('#themeToggle');
    expect(document.documentElement.dataset.theme).toBe('light');
    toggle.click();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('bc-theme')).toBe('dark');
    toggle.click();
    expect(toggle.dataset.mode).toBe('system');
    toggle.click();
    expect(toggle.dataset.mode).toBe('light');
  });

  it('reacts to the OS changing only in system mode', async () => {
    const page = await loadPage();
    expect(document.documentElement.dataset.theme).toBe('light');
    page.setDarkScheme(true);
    expect(document.documentElement.dataset.theme).toBe('dark');

    localStorage.setItem('bc-theme', 'light');
    page.setDarkScheme(false);
    page.setDarkScheme(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('falls back to system when storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await loadPage();
    expect($('#themeToggle').dataset.mode).toBe('system');
    expect(() => $('#themeToggle').click()).not.toThrow();
  });
});

describe('header', () => {
  it('shrinks and shows back-to-top as the page scrolls', async () => {
    await loadPage();
    expect($('#siteHeader').classList.contains('scrolled')).toBe(false);
    window.scrollY = 700;
    window.dispatchEvent(new Event('scroll'));
    expect($('#siteHeader').classList.contains('scrolled')).toBe(true);
    expect($('#backToTop').classList.contains('show')).toBe(true);
    window.scrollY = 0;
    window.dispatchEvent(new Event('scroll'));
    expect($('#siteHeader').classList.contains('scrolled')).toBe(false);
  });
});

describe('mobile menu', () => {
  it('opens and closes from the toggle', async () => {
    await loadPage();
    const toggle = $('#menuToggle');
    toggle.click();
    expect($('#navLinks').classList.contains('open')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Close menu');
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes when a link is chosen', async () => {
    await loadPage();
    $('#menuToggle').click();
    $('#navLinks').click();
    expect($('#navLinks').classList.contains('open')).toBe(true);
    $('#navLinks a').click();
    expect($('#navLinks').classList.contains('open')).toBe(false);
  });

  it('closes on Escape and returns focus to the toggle', async () => {
    await loadPage();
    key(document, 'Escape');
    $('#menuToggle').click();
    key(document, 'Escape');
    expect($('#navLinks').classList.contains('open')).toBe(false);
    expect(document.activeElement).toBe($('#menuToggle'));
  });
});

describe('skip link', () => {
  it('moves focus to the main content', async () => {
    vi.useFakeTimers();
    await loadPage();
    $('.skip-link').click();
    vi.runAllTimers();
    expect(document.activeElement).toBe($('#main'));
  });
});

describe('scroll reveal', () => {
  it('reveals sections as they come into view', async () => {
    const page = await loadPage();
    const el = $('[data-reveal]');
    expect(el.classList.contains('in-view')).toBe(false);
    page.intersect(el, false);
    expect(el.classList.contains('in-view')).toBe(false);
    page.intersect(el);
    expect(el.classList.contains('in-view')).toBe(true);
  });

  it('shows everything at once with reduced motion', async () => {
    await loadPage({ reducedMotion: true });
    expect($$('[data-reveal]').every((el) => el.classList.contains('in-view'))).toBe(true);
  });

  it('shows everything at once without IntersectionObserver', async () => {
    await loadPage({ intersectionObserver: false });
    expect($$('[data-reveal]').every((el) => el.classList.contains('in-view'))).toBe(true);
  });
});

describe('counters', () => {
  it('counts up to the target when seen', async () => {
    const page = await loadPage();
    const el = $('[data-count="500"]');
    page.intersect(el, false);
    page.intersect(el);
    page.runFrames(1);
    expect(el.textContent).toBe('0+');
    page.runFrames(200);
    expect(el.textContent).toBe('500+');
  });

  it('writes plain numbers straight away', async () => {
    const page = await loadPage();
    const el = $('[data-count="2012"]');
    page.intersect(el);
    expect(el.textContent).toBe('2012');
  });

  it('skips the animation with reduced motion', async () => {
    const page = await loadPage({ reducedMotion: true });
    const el = $('[data-count="100"]');
    page.intersect(el);
    expect(el.textContent).toBe('100%');
  });

  it('animates every counter without IntersectionObserver', async () => {
    const page = await loadPage({ intersectionObserver: false });
    page.runFrames(200);
    expect($('[data-count="7"]').textContent).toBe('7');
  });
});

describe('scrollspy', () => {
  it('marks the link of the section in view, with aliases', async () => {
    const page = await loadPage();
    const links = Object.fromEntries($$('.nav-links a').map((a) => [a.getAttribute('href').slice(1), a]));
    const active = () => Object.keys(links).filter((id) => links[id].classList.contains('active'));

    for (const section of $$('main section[id]')) {
      page.intersect(section, false);
      page.intersect(section);
      const expected = { home: 'about', booking: 'services', testimonials: 'compliance' }[section.id] ?? section.id;
      expect(active()).toEqual(links[expected] ? [expected] : []);
    }
  });
});

describe('footer', () => {
  it('shows the current year', async () => {
    await loadPage();
    expect($('#year').textContent).toBe(String(new Date().getFullYear()));
  });
});

describe('cookie banner', () => {
  it('shows until accepted, reserving space for itself', async () => {
    vi.useFakeTimers();
    await loadPage();
    const banner = $('#cookieBanner');
    expect(banner.hidden).toBe(false);
    expect(document.body.classList.contains('has-cookie-banner')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--cookie-banner-h')).toBe('0px');
    window.dispatchEvent(new Event('resize'));

    $('#cookieAccept').click();
    expect(localStorage.getItem('bc-cookie-consent')).toBe('accepted');
    expect(banner.classList.contains('is-hiding')).toBe(true);
    expect(document.body.classList.contains('has-cookie-banner')).toBe(false);
    vi.runAllTimers();
    expect(banner.hidden).toBe(true);
  });

  it('hides straight away with reduced motion', async () => {
    await loadPage({ reducedMotion: true });
    $('#cookieAccept').click();
    expect($('#cookieBanner').hidden).toBe(true);
  });

  it('stays hidden once consent is stored', async () => {
    await loadPage({ storage: { 'bc-cookie-consent': 'accepted' } });
    expect($('#cookieBanner').hidden).toBe(true);
  });

  it('treats blocked storage as no consent', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await loadPage({ reducedMotion: true });
    expect($('#cookieBanner').hidden).toBe(false);
    $('#cookieAccept').click();
    expect($('#cookieBanner').hidden).toBe(true);
  });
});

describe('focus not obscured', () => {
  const rect = (top, bottom) => ({ top, bottom, left: 0, right: 1000, height: bottom - top, width: 1000 });

  it('scrolls a focused element out from under the fixed header', async () => {
    await loadPage({ reducedMotion: true, storage: { 'bc-cookie-consent': 'accepted' } });
    window.innerHeight = 800;
    window.scrollBy = vi.fn();
    const header = $('#siteHeader');
    header.style.position = 'fixed';
    header.getBoundingClientRect = () => rect(0, 80);
    const link = $('main a[href]');
    link.getBoundingClientRect = () => rect(20, 40);
    link.focus();
    expect(window.scrollBy).toHaveBeenCalledWith({ top: 20 - (80 + (720 - 20) / 2), behavior: 'auto' });
  });

  it('sits just below the header when the clear band is too small', async () => {
    vi.useFakeTimers();
    await loadPage();
    window.innerHeight = 100;
    window.scrollBy = vi.fn();
    const header = $('#siteHeader');
    header.style.position = 'fixed';
    header.getBoundingClientRect = () => rect(0, 80);
    const banner = $('#cookieBanner');
    banner.style.position = 'fixed';
    banner.getBoundingClientRect = () => rect(60, 100);
    const link = $('main a[href]');
    link.getBoundingClientRect = () => rect(10, 70);
    link.focus();
    expect(window.scrollBy).toHaveBeenCalledWith({ top: 10 - 88, behavior: 'smooth' });
    // A second focus while the first scroll runs is left alone.
    $$('main a[href]')[1].focus();
    expect(window.scrollBy).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
  });

  it('leaves visible, zero-height and dialog elements alone', async () => {
    await loadPage({ storage: { 'bc-cookie-consent': 'accepted' } });
    window.scrollBy = vi.fn();
    const links = $$('main a[href]');
    links[0].focus(); // no fixed overlays measured as covering anything
    const header = $('#siteHeader');
    header.style.position = 'fixed';
    header.getBoundingClientRect = () => rect(0, 80);
    links[1].getBoundingClientRect = () => rect(0, 0);
    links[1].focus();
    links[2].getBoundingClientRect = () => rect(200, 220);
    links[2].focus();
    $('.modal-overlay button').focus();
    document.body.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});
