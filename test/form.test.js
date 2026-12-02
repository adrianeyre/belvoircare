import { afterEach, describe, expect, it, vi } from 'vitest';
import { $, loadPage } from './load-page.js';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const form = () => $('#bookingForm');
const field = (name) => form().elements.namedItem(name);
const error = (name) => $(`[data-error-for="${name}"]`).textContent;
const submit = () => form().dispatchEvent(new Event('submit', { cancelable: true }));
const blur = (name) => field(name).dispatchEvent(new Event('blur'));

describe('booking form', () => {
  it('reports every missing field and focuses the first', async () => {
    await loadPage();
    submit();
    expect(error('name')).toBe('Please enter your name.');
    expect(error('email')).toBe('Please enter your email.');
    expect(error('message')).toBe('Please add a few details about your event.');
    expect(field('name').getAttribute('aria-invalid')).toBe('true');
    expect(field('name').closest('.field').classList.contains('invalid')).toBe(true);
    expect(document.activeElement).toBe(field('name'));
  });

  it('rejects an invalid email and focuses it', async () => {
    await loadPage();
    field('name').value = 'Sam';
    field('email').value = 'not-an-email';
    field('message').value = 'A village fete';
    submit();
    expect(error('name')).toBe('');
    expect(error('email')).toBe('Please enter a valid email address.');
    expect(document.activeElement).toBe(field('email'));
    // Submitting again leaves the identical message alone.
    submit();
    expect(error('email')).toBe('Please enter a valid email address.');
  });

  it('checks fields on blur without nagging about empty ones', async () => {
    await loadPage();
    blur('name');
    expect(error('name')).toBe('');
    field('email').value = 'bad';
    blur('email');
    expect(error('email')).toBe('Please enter a valid email address.');
    field('email').value = 'sam@example.com';
    blur('email');
    expect(error('email')).toBe('');
    expect(field('email').hasAttribute('aria-invalid')).toBe(false);
  });

  it('opens a pre-filled email and thanks the user', async () => {
    vi.useFakeTimers();
    await loadPage();
    const hrefs = [];
    const location = {
      set href(value) {
        hrefs.push(value);
      },
    };
    vi.spyOn(window, 'location', 'get').mockReturnValue(location);

    field('name').value = ' Sam ';
    field('email').value = 'sam@example.com';
    field('message').value = 'Festival, 2,000 people';
    submit();
    const button = $('.form-submit');
    expect(button.disabled).toBe(true);
    expect(button.classList.contains('loading')).toBe(true);

    vi.advanceTimersByTime(600);
    expect(hrefs).toHaveLength(1);
    const url = new URL(hrefs[0]);
    expect(url.protocol).toBe('mailto:');
    expect(url.pathname).toBe('events@belvoircare.com');
    expect(url.searchParams.get('subject')).toBe('Event medical cover enquiry — Sam');
    const body = url.searchParams.get('body');
    expect(body).toContain('Name: Sam');
    expect(body).toContain('Phone: —');
    expect(body).toContain('Festival, 2,000 people');
    expect(button.disabled).toBe(false);
    expect($('.form-success').textContent).toContain('Thanks!');
    expect(field('name').value).toBe('');
  });
});
