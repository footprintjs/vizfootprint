// @vitest-environment jsdom
/**
 * A CITED PHRASE'S ONE ELEMENT (`./citedLinkProps.ts`, `./CitedLink.tsx`).
 *
 * | kind | element | what it wears | its press |
 * |---|---|---|---|
 * | `seek` | `<button type="button">` | `data-vzf-link="seek"`, `data-vzf-seek`, its target, `aria-current` when here | `onPress` |
 * | `apply` | `<button type="button">` | `data-vzf-link="apply"`, no `data-vzf-seek`, the linked look and words | `onPress` |
 * | `pin` | `<button type="button">` | `data-vzf-link="pin"`, `aria-pressed` from the pin, the linked look | the pin's toggle, Escape lets go |
 * | `pin`, its rows being read | the same `<button>` | `aria-disabled`, the title and description saying the rows are read | the pin's (a press that does nothing) |
 * | `broken` | `<span>` | `data-vzf-link="broken"`, its target, the sentence drawn beside the words | none |
 * | `words` | `<span>` | `data-vzf-link="words"`, its target, a tooltip | none |
 * | a sentence that repeats the words (`quiet`) | — | kept in the name, hidden from the eye | — |
 * | a kind change in place (seek → pin) | the same element | focus stays | — |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { CitedLink } from './CitedLink.js';
import { ROWS_BEING_READ, citedLink, citedLinkTag, type CitedLinkParts } from './citedLinkProps.js';
import type { LinkedPhrase } from './useLinkedPhrases.js';

afterEach(cleanup);

const handlers = { onPointerEnter: vi.fn(), onPointerLeave: vi.fn(), onFocus: vi.fn(), onBlur: vi.fn() };
const pinned = (pressed: boolean, reading = false): LinkedPhrase => ({
  handlers,
  'data-hovered': reading ? undefined : 'some',
  'aria-description': reading ? undefined : '2 of 4 rows of this phrase are pointed at',
  pin: { 'aria-pressed': pressed, onClick: vi.fn(), onKeyDown: vi.fn() },
  ...(reading ? { reading: true as const } : {}),
});

describe('citedLinkTag', () => {
  it.each([
    ['seek', 'button'],
    ['apply', 'button'],
    ['pin', 'button'],
    ['broken', 'span'],
    ['words', 'span'],
  ] as const)('%s is a <%s>', (kind, tag) => {
    expect(citedLinkTag(kind)).toBe(tag);
  });
});

describe('citedLink', () => {
  it('seek: a button that only navigates, here when the cursor stands at its commit', () => {
    const onPress = vi.fn();
    const props = citedLink({ kind: 'seek', ref: { commit: 's2' }, className: 'vzf-phrase', title: 'commit #s2', here: true, onPress, check: 'quiet' });
    expect(props).toMatchObject({ type: 'button', className: 'vzf-phrase', 'data-vzf-link': 'seek', 'data-vzf-seek': '', 'data-ref-commit': 's2', 'data-check': 'quiet', title: 'commit #s2', 'aria-current': 'true', onClick: onPress });
    expect(props['data-ref-saved']).toBeUndefined();
    expect(citedLink({ kind: 'seek', ref: { bookmark: 'b1' }, className: 'x' })['aria-current']).toBeUndefined();
  });

  it('seek, linked to the rows of its moment: the press stays the seek; the linked look rides on it, and its words follow the place\'s own', () => {
    const onPress = (): void => {};
    const props = citedLink({ kind: 'seek', ref: { commit: 's2' }, className: 'x', onPress, linked: pinned(false) });
    expect(props).toMatchObject({ type: 'button', 'data-vzf-link': 'seek', 'data-vzf-seek': '', 'data-ref-commit': 's2', onClick: onPress, 'data-hovered': 'some', 'aria-description': '2 of 4 rows of this phrase are pointed at' });
    expect(props['aria-pressed']).toBeUndefined(); // a seek is never a toggle
    expect(citedLink({ kind: 'seek', ref: { commit: 's2' }, className: 'x', description: 'go there', onPress, linked: pinned(false) })['aria-description']).toBe('go there; 2 of 4 rows of this phrase are pointed at');
    expect(citedLink({ kind: 'seek', ref: { commit: 's2' }, className: 'x', description: 'go there', onPress })['aria-description']).toBe('go there');
  });

  it('apply: a button that acts, never marked seek-only; the linked look and words ride on it', () => {
    const props = citedLink({ kind: 'apply', ref: { saved: 'p1' }, className: 'x', linked: pinned(false) });
    expect(props).toMatchObject({ type: 'button', 'data-vzf-link': 'apply', 'data-ref-saved': 'p1', 'data-hovered': 'some', 'aria-description': '2 of 4 rows of this phrase are pointed at' });
    expect(props['data-vzf-seek']).toBeUndefined();
    expect(citedLink({ kind: 'apply', ref: { saved: 'p1' }, className: 'x', description: 'own words', linked: pinned(false) })['aria-description']).toBe('own words');
  });

  it('pin: a toggle button whose press and Escape are the pin’s', () => {
    const linked = pinned(true);
    const props = citedLink({ kind: 'pin', ref: { saved: 'p1' }, className: 'x', title: 'east', description: 'east; some', label: 'east, cited', linked });
    expect(props).toMatchObject({ type: 'button', 'data-vzf-link': 'pin', 'aria-pressed': true, 'aria-label': 'east, cited', title: 'east', 'aria-description': 'east; some', 'data-hovered': 'some', onClick: linked.pin!.onClick, onKeyDown: linked.pin!.onKeyDown });
    expect(props['aria-disabled']).toBeUndefined();
  });

  it('pin, its rows being read: the same button, disabled, saying so — and a pin without a title says nothing more', () => {
    const props = citedLink({ kind: 'pin', ref: { saved: 'p1' }, className: 'x', title: 'east', description: 'east', linked: pinned(true, true) });
    expect([props['aria-disabled'], props.title, props['aria-description'], props['data-hovered']]).toEqual([true, `east; ${ROWS_BEING_READ}`, `east; ${ROWS_BEING_READ}`, undefined]);
    expect(citedLink({ kind: 'pin', ref: { saved: 'p1' }, className: 'x', linked: pinned(false, true) }).title).toBeUndefined();
  });

  it.each(['broken', 'words'] as const)('%s: no control — its target and tooltip only, no press and no handlers', (kind) => {
    expect(citedLink({ kind, ref: { bookmark: 'b9' }, className: 'x', title: 'why', onPress: vi.fn(), linked: pinned(false) })).toEqual({ className: 'x', 'data-vzf-link': kind, 'data-ref-commit': undefined, 'data-ref-bookmark': 'b9', 'data-ref-saved': undefined, 'data-check': undefined, title: 'why' });
  });
});

describe('<CitedLink>', () => {
  const draw = (link: CitedLinkParts, sentence?: string, quiet?: boolean) => render(<CitedLink link={link} sentence={sentence} quiet={quiet}>the words</CitedLink>).container.firstElementChild as HTMLElement;

  it('a broken citation is the author’s words with the sentence beside them, never a control', () => {
    const el = draw({ kind: 'broken', ref: { bookmark: 'b9' }, className: 'vzf-phrase vzf-phrase-plain' }, 'cited bookmark "Gone", not held');
    expect(el.outerHTML).toBe('<span class="vzf-phrase vzf-phrase-plain" data-vzf-link="broken" data-ref-bookmark="b9"><span class="vzf-phrase-status"> (cited bookmark "Gone", not held)</span></span>'.replace('><span', '>the words<span'));
  });

  it('a control with a quiet sentence keeps it in its name and hides it from the eye; with none, draws the words alone', () => {
    const onPress = vi.fn();
    const el = draw({ kind: 'seek', ref: { commit: 's2' }, className: 'vzf-phrase', onPress }, 'cites #s2', true);
    expect([el.tagName, el.textContent, el.querySelector('.vzf-sr-only')?.textContent]).toEqual(['BUTTON', 'the words (cites #s2)', ' (cites #s2)']);
    fireEvent.click(el);
    expect(onPress).toHaveBeenCalledTimes(1);
    cleanup();
    expect(draw({ kind: 'words', ref: { saved: 'p1' }, className: 'x', title: 'east' }).outerHTML).toBe('<span class="x" data-vzf-link="words" data-ref-saved="p1" title="east">the words</span>');
  });

  it('a citation whose kind changes in place (a seek, then a pin) stays the same element, and keeps its focus', () => {
    const view = render(<CitedLink link={{ kind: 'seek', ref: { commit: 's1' }, className: 'x' }}>one</CitedLink>);
    const el = view.container.querySelector('button')!;
    el.focus();
    view.rerender(<CitedLink link={{ kind: 'pin', ref: { saved: 'p1' }, className: 'x', linked: pinned(false) }}>one</CitedLink>);
    expect([view.container.querySelector('button') === el, document.activeElement === el, el.getAttribute('data-vzf-link'), el.getAttribute('aria-pressed')]).toEqual([true, true, 'pin', 'false']);
  });
});
