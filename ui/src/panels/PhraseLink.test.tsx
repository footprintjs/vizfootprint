// @vitest-environment jsdom
/**
 * A CITED PHRASE IS ITS OWN LINK, AND SAYS WHAT THE RECORD SAYS ABOUT IT.
 *
 * "today" is main `7cbb696`: the phrase was underlined text and a numbered
 * button after it was the control; the check the session serves on a ref was
 * dropped by the adapter, so nothing was said about the record.
 *
 * | # | ref kind | check served                    | cursor          | today                         | after                                                                 |
 * |---|----------|---------------------------------|-----------------|-------------------------------|-----------------------------------------------------------------------|
 * | 1 | commit   | none (no claim on the record)   | elsewhere       | words + numbered button       | the words are the button; nothing said about the record               |
 * | 2 | commit   | none                            | at the commit   | no mark                       | `aria-current="true"` + `vzf-phrase-here`                             |
 * | 3 | commit   | holds, 8 at s2                  | elsewhere       | nothing said                  | button, "(holds at #s2)", the only status that says "holds at"        |
 * | 4 | commit   | differs, 8 at s2                | at the commit   | nothing said                  | button, the author's words unchanged and marked, "(record holds 8 at #s2)", here |
 * | 5 | commit   | cites, at s1                    | elsewhere       | nothing said                  | button, "(cites #s1)"                                                 |
 * | 6 | commit   | not-held                        | any             | a button that seeks nowhere   | plain words, no control, "(cited #s9, not held)", never "here"        |
 * | 7 | commit   | off-branch, at s5               | at s5           | a button                      | plain words, no control, "(cites #s5, on another path)", never "here" |
 * | 8 | commit   | not-checked × each known reason | elsewhere       | nothing said                  | button, "(not checked: <the reason in words>)"                        |
 * | 9 | commit   | not-checked, unknown / absent reason | — | — | "not checked: reason not stated" / "not checked" |
 * |10 | commit   | a status this build does not know (by hand) | —  | —                             | button, "(not checked)"                                               |
 * |11 | bookmark | none                            | at its commit   | numbered button               | button → onBookmark(id); never "here" (only a commit ref is)          |
 * |12 | bookmark | cites, at s3                    | at s3           | —                             | button, "(cites #s3)", NOT here: the check's `at` is not the ref's own commit |
 * |13 | bookmark | not-held                        | —               | —                             | plain words, "(cited bookmark "Start", not held)"                     |
 * |13b| bookmark | off-branch, at s5               | —               | —                             | STILL a button → onBookmark(id) (a bookmark is a named position on any path), "(bookmark "Later" is on another path)" |
 * |14 | saved    | none                            | —               | numbered button               | button → onSaved(id), no `data-vzf-seek`, never "here"                |
 * |15 | saved    | cites (no position)             | —               | —                             | "(cites saved selection "coastal")"                                   |
 * |16 | any linked | —                             | —               | hover showed a tooltip        | hover/focus → onPoint(ref), leave/blur → onPoint(null); never onSeek  |
 * |17 | commit, bookmark / saved | —              | Present mode    | anchor kept / paused          | the phrase keeps / loses its tab stop (`../layout/VizCockpit.phrase.test.tsx`) |
 * |18 | commit   | holds, through a real session   | before/after a click | —                        | `./PhraseLink.session.test.tsx`                                       |
 * |19 | commit, bookmark, saved | none / cites    | NO cursor passed | —                            | none is "here" (the guard: an absent position never equals an absent cursor) |
 * |20 | saved    | cites with a stray `at` s3 (by hand) | at s3      | —                             | not "here"                                                            |
 * |21 | commit   | reason named like an inherited property | — | — | "not checked: reason not stated" |
 * |22 | commit   | holds, inside a sentence        | —               | —                             | the status is its own `vzf-phrase-status` element (`user-select: none`); the author's text nodes are unchanged and in order |
 * |23 | commit   | cites, the phrase IS `#s2`      | —               | —                             | the status is not drawn (`vzf-sr-only`), the name reads "#s2 (cites #s2)" once; other statuses always drawn |
 * |24 | any linked, in one text | —               | —               | —                             | the host hears the ONE ref the text points at (pointer wins, else focus, else `null`), only on a change; focus A, pointer B, pointer away → A, B, A |
 */
import { readFileSync } from 'node:fs';
import { StrictMode } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { mapClaimCheck } from '../adapter/proseRefs.js';
import { CHECK_STATUSES, NOT_CHECKED_REASONS } from 'vizfootprint/prose';
import { PhraseLink } from './PhraseLink.js';
import { ProseText } from './ProseText.js';
import type { ClaimCheckView, ProseRefView } from '../adapter/types.js';

afterEach(cleanup);

const commit = (check?: ClaimCheckView): ProseRefView => ({ span: [0, 1], commit: 's2', ...(check !== undefined ? { check } : {}) });
/** Draw one phrase and hand back its root element (a button, or the plain span). */
const draw = (cited: ProseRefView, cursor?: string | null, words = 'eight formal dresses'): HTMLElement => {
  const { container } = render(
    <PhraseLink cited={cited} cursor={cursor}>
      {words}
    </PhraseLink>,
  );
  return container.firstElementChild as HTMLElement;
};

describe('the phrase is the control', () => {
  it('row 1: a commit ref with no check is a button whose words are the phrase; it says nothing about the record and seeks on click', () => {
    const onSeek = vi.fn();
    render(
      <PhraseLink cited={commit()} onSeek={onSeek}>
        eight formal dresses
      </PhraseLink>,
    );
    const button = screen.getByRole('button', { name: 'eight formal dresses' });
    expect(button.getAttribute('type')).toBe('button'); // a real button: Tab reaches it, Enter and Space activate it natively
    expect(button.hasAttribute('tabindex')).toBe(false);
    expect(button.querySelector('.vzf-phrase-status')).toBeNull(); // missing is shown as missing
    expect(button.getAttribute('data-check')).toBe('quiet');
    expect(button.hasAttribute('data-vzf-seek')).toBe(true);
    fireEvent.click(button);
    expect(onSeek).toHaveBeenCalledWith('s2');
    // no key handler of its own: Enter and Space reach onSeek only through the button's own click, so one press is one seek
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyDown(button, { key: ' ' });
    expect(onSeek).toHaveBeenCalledTimes(1);
  });

  it('row 16: pointing and focusing tell the host through onPoint and NEVER move the cursor; leaving says null', () => {
    const onSeek = vi.fn();
    const onBookmark = vi.fn();
    const onSaved = vi.fn();
    const onPoint = vi.fn();
    const cited: ProseRefView = { span: [0, 5], commit: 's2', check: { status: 'holds', recorded: 8, at: 's2' } };
    render(<ProseText text="eight" refs={[cited]} onSeek={onSeek} onBookmark={onBookmark} onSaved={onSaved} onPoint={onPoint} />);
    const button = screen.getByRole('button');
    fireEvent.pointerEnter(button);
    expect(onPoint).toHaveBeenLastCalledWith(cited);
    fireEvent.pointerLeave(button);
    expect(onPoint).toHaveBeenLastCalledWith(null);
    fireEvent.focus(button);
    expect(onPoint).toHaveBeenLastCalledWith(cited);
    fireEvent.blur(button);
    expect(onPoint).toHaveBeenLastCalledWith(null);
    fireEvent.mouseOver(button);
    fireEvent.mouseMove(button);
    expect(onPoint).toHaveBeenCalledTimes(4);
    expect(onSeek).not.toHaveBeenCalled();
    expect(onBookmark).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('a phrase alone (no `pointing` from a text) tells nobody, and pointing and focusing do nothing at all', () => {
    const onSeek = vi.fn();
    render(
      <PhraseLink cited={commit()} onSeek={onSeek}>
        eight
      </PhraseLink>,
    );
    const button = screen.getByRole('button');
    fireEvent.pointerEnter(button);
    fireEvent.focus(button);
    fireEvent.blur(button);
    fireEvent.pointerLeave(button);
    expect(onSeek).not.toHaveBeenCalled();
  });
});

describe('row 24: the host hears the ONE ref this text points at, only when it changes', () => {
  const A: ProseRefView = { span: [0, 5], commit: 's1', check: { status: 'holds', recorded: 8, at: 's1' } };
  const B: ProseRefView = { span: [6, 10], commit: 's2', check: { status: 'cites', at: 's2' } };
  const C: ProseRefView = { span: [11, 16], commit: 's3', check: { status: 'cites', at: 's3' } };
  const text = 'alpha beta gamma';
  const drawText = (onPoint: (r: ProseRefView | null) => void, refs: readonly ProseRefView[] = [A, B, C]) => <ProseText text={text} refs={refs} onPoint={onPoint} />;
  const phrase = (words: string) => screen.getByRole('button', { name: new RegExp(`^${words} `) });

  it("the reader's case: focus A, pointer onto B, pointer away, then blur A → A, B, A, null", () => {
    const onPoint = vi.fn();
    render(drawText(onPoint));
    fireEvent.focus(phrase('alpha'));
    fireEvent.pointerEnter(phrase('beta'));
    fireEvent.pointerLeave(phrase('beta'));
    expect(onPoint.mock.calls).toEqual([[A], [B], [A]]);
    fireEvent.blur(phrase('alpha'));
    expect(onPoint.mock.calls).toEqual([[A], [B], [A], [null]]);
  });

  it('the phrase under the pointer wins over the focused one; the focus moving under it says nothing', () => {
    const onPoint = vi.fn();
    render(drawText(onPoint));
    fireEvent.pointerEnter(phrase('beta'));
    fireEvent.focus(phrase('alpha'));
    fireEvent.blur(phrase('alpha'));
    fireEvent.focus(phrase('gamma'));
    expect(onPoint.mock.calls).toEqual([[B]]);
    fireEvent.pointerLeave(phrase('beta'));
    expect(onPoint.mock.calls).toEqual([[B], [C]]);
    fireEvent.blur(phrase('gamma'));
    expect(onPoint.mock.calls).toEqual([[B], [C], [null]]);
  });

  it('never the same ref twice in a row, never null twice; a leave of a phrase not held says nothing', () => {
    const onPoint = vi.fn();
    render(drawText(onPoint));
    fireEvent.pointerEnter(phrase('alpha'));
    fireEvent.pointerEnter(phrase('alpha'));
    fireEvent.pointerLeave(phrase('beta')); // a late leave from another phrase does not let go of the one under the pointer
    fireEvent.focus(phrase('alpha'));
    fireEvent.blur(phrase('beta'));
    fireEvent.pointerLeave(phrase('alpha'));
    fireEvent.blur(phrase('alpha'));
    fireEvent.blur(phrase('alpha'));
    fireEvent.pointerLeave(phrase('alpha'));
    expect(onPoint.mock.calls).toEqual([[A], [null]]);
  });

  it('a new read: equal refs say nothing; a pointed phrase that now cites something else tells the new ref', () => {
    const onPoint = vi.fn();
    const { rerender } = render(drawText(onPoint));
    fireEvent.pointerEnter(phrase('alpha'));
    rerender(drawText(onPoint, [{ ...A, check: { ...A.check! } }, { ...B }, { ...C }])); // the same words, rebuilt by a poll
    expect(onPoint.mock.calls).toEqual([[A]]);
    const moved: ProseRefView = { ...A, commit: 's9', check: { status: 'cites', at: 's9' } };
    rerender(drawText(onPoint, [moved, B, C]));
    expect(onPoint.mock.calls).toEqual([[A], [moved]]);
    const later: ProseRefView = { ...moved, check: { status: 'cites', at: 's10' } }; // only where the check stands moved: a different ref
    rerender(drawText(onPoint, [later, B, C]));
    expect(onPoint.mock.calls).toEqual([[A], [moved], [later]]);
  });

  it('a pointed phrase that turns into plain words hands over to the focused one; then the text unmounts → null once', () => {
    const onPoint = vi.fn();
    const { rerender, unmount } = render(drawText(onPoint));
    fireEvent.focus(phrase('beta'));
    fireEvent.pointerEnter(phrase('alpha'));
    rerender(drawText(onPoint, [{ ...A, check: { status: 'not-held' } }, B, C]));
    expect(onPoint.mock.calls).toEqual([[B], [A], [B]]);
    rerender(drawText(onPoint, [{ ...A, check: { status: 'not-held' } }, { ...B, check: { status: 'off-branch', at: 's2' } }, C]));
    expect(onPoint.mock.calls).toEqual([[B], [A], [B], [null]]);
    rerender(drawText(onPoint)); // links again, but nothing is pointed now: nothing is said
    unmount();
    expect(onPoint).toHaveBeenCalledTimes(4);
  });

  it('a phrase that leaves the text while pointed is let go, and the text that unmounts while pointed says null once', () => {
    const onPoint = vi.fn();
    const { rerender, unmount } = render(drawText(onPoint));
    fireEvent.pointerEnter(phrase('gamma'));
    rerender(drawText(onPoint, [A, B]));
    expect(onPoint.mock.calls).toEqual([[C], [null]]);
    fireEvent.pointerEnter(phrase('beta'));
    unmount();
    expect(onPoint.mock.calls).toEqual([[C], [null], [B], [null]]);
    const quiet = vi.fn();
    render(drawText(quiet)).unmount();
    expect(quiet).not.toHaveBeenCalled();
  });

  it('the latest onPoint is the one called', () => {
    const first = vi.fn();
    const now = vi.fn();
    const { rerender } = render(drawText(first));
    fireEvent.pointerEnter(phrase('alpha'));
    rerender(drawText(now));
    fireEvent.pointerLeave(phrase('alpha'));
    expect(first.mock.calls).toEqual([[A]]);
    expect(now.mock.calls).toEqual([[null]]);
  });

  it('two texts are independent: each reports its own phrases', () => {
    const one = vi.fn();
    const two = vi.fn();
    render(
      <>
        <ProseText text="alpha" refs={[A]} onPoint={one} />
        <ProseText text="beta" refs={[{ ...B, span: [0, 4] }]} onPoint={two} />
      </>,
    );
    fireEvent.focus(phrase('alpha'));
    fireEvent.pointerEnter(phrase('beta'));
    fireEvent.pointerLeave(phrase('beta'));
    expect(one.mock.calls).toEqual([[A]]);
    expect(two.mock.calls).toEqual([[{ ...B, span: [0, 4] }], [null]]);
  });

  it('StrictMode stays balanced: nothing on mount, the ref, then null on unmount', () => {
    const onPoint = vi.fn();
    const { unmount } = render(<StrictMode>{drawText(onPoint)}</StrictMode>);
    expect(onPoint).not.toHaveBeenCalled();
    fireEvent.pointerEnter(phrase('alpha'));
    unmount();
    expect(onPoint.mock.calls).toEqual([[A], [null]]);
  });
});

describe('what the record says, in words', () => {
  it('rows 3–7: each status reads as its own sentence; a target not held or not on the path is plain words, not a control', () => {
    const cases: readonly [ClaimCheckView, string, boolean][] = [
      [{ status: 'holds', recorded: 8, at: 's2' }, 'holds at #s2', true],
      [{ status: 'differs', recorded: 8, at: 's2' }, 'record holds 8 at #s2', true],
      [{ status: 'cites', at: 's1' }, 'cites #s1', true],
      [{ status: 'not-held' }, 'cited #s2, not held', false],
      [{ status: 'off-branch', at: 's5' }, 'cites #s5, on another path', false],
    ];
    for (const [check, sentence, linked] of cases) {
      const root = draw(commit(check));
      expect(root.querySelector('.vzf-phrase-status')?.textContent, check.status).toBe(` (${sentence})`);
      expect(root.tagName, check.status).toBe(linked ? 'BUTTON' : 'SPAN');
      expect(root.getAttribute('data-check')).toBe(check.status);
      if (!linked) {
        expect(root.hasAttribute('data-vzf-seek'), 'plain words promise no navigation').toBe(false);
        expect(root.querySelector('button')).toBeNull();
      }
      cleanup();
    }
  });

  it("row 4: differs keeps the author's words unchanged, marks them, and prints the record's number beside them", () => {
    const root = draw(commit({ status: 'differs', recorded: 2, at: 's1' }), null, 'Three big orders');
    expect(root.textContent).toBe('Three big orders (record holds 2 at #s1)');
    expect(root.firstChild?.textContent).toBe('Three big orders'); // the words as written, first and whole
    expect(root.classList.contains('vzf-phrase-differs')).toBe(true);
  });

  it('row 8: every reason the type lists has its own plain words', () => {
    for (const reason of NOT_CHECKED_REASONS) {
      const root = draw(commit({ status: 'not-checked', at: 's2', reason }));
      const said = root.querySelector('.vzf-phrase-status')!.textContent!;
      expect(said, reason).toMatch(/^ \(not checked: [a-z][^()]+\)$/);
      expect(root.tagName).toBe('BUTTON'); // the link stays
      cleanup();
    }
    const said = NOT_CHECKED_REASONS.map((reason) => {
      const root = draw(commit({ status: 'not-checked', reason }));
      const text = root.querySelector('.vzf-phrase-status')!.textContent!;
      cleanup();
      return text;
    });
    expect(new Set(said).size, 'no two reasons read the same').toBe(NOT_CHECKED_REASONS.length);
  });

  it('rows 9–10: an unfamiliar supplied reason stays unstated; an unfamiliar status reads "not checked"', () => {
    expect(draw(commit({ status: 'not-checked' })).querySelector('.vzf-phrase-status')!.textContent).toBe(' (not checked)');
    cleanup();
    expect(draw(commit({ status: 'not-checked', reason: 'a-future-reason' } as unknown as ClaimCheckView)).querySelector('.vzf-phrase-status')!.textContent).toBe(' (not checked: reason not stated)');
    cleanup();
    const fromWire = mapClaimCheck({ status: 'not-checked', reason: 'private-future-value' });
    expect(draw(commit(fromWire)).textContent).toContain('not checked: reason not stated');
    cleanup();
    const root = draw(commit({ status: 'holds-roughly', recorded: 8, at: 's2' } as unknown as ClaimCheckView));
    expect(root.querySelector('.vzf-phrase-status')!.textContent).toBe(' (not checked)');
    expect(root.tagName).toBe('BUTTON');
  });

  it('row 21: an inherited property name reads "reason not stated"', () => {
    for (const reason of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      const root = draw(commit({ status: 'not-checked', reason } as unknown as ClaimCheckView));
      expect(root.querySelector('.vzf-phrase-status')!.textContent, reason).toBe(' (not checked: reason not stated)');
      cleanup();
    }
  });

  it("row 22: the status is its own element, kept out of a copy, and the author's text nodes are unchanged and in order", () => {
    const text = 'There are 8 formal dresses, not 9 of them.';
    const { container } = render(
      <ProseText
        text={text}
        refs={[
          { span: [10, 11], commit: 's2', check: { status: 'holds', recorded: 8, at: 's2' } },
          { span: [32, 33], commit: 's2', check: { status: 'differs', recorded: 8, at: 's2' } },
        ]}
      />,
    );
    const status = [...container.querySelectorAll('.vzf-phrase-status')];
    expect(status.map((el) => [el.tagName, el.textContent])).toEqual([
      ['SPAN', ' (holds at #s2)'],
      ['SPAN', ' (record holds 8 at #s2)'],
    ]);
    for (const el of status) expect([...el.childNodes].every((node) => node.nodeType === Node.TEXT_NODE)).toBe(true); // only its own words, nothing of the author's inside it
    const authors: string[] = [];
    const walk = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node !== null; node = walk.nextNode()) if (node.parentElement?.closest('.vzf-phrase-status') == null) authors.push(node.textContent!);
    expect(authors).toEqual(['There are ', '8', ' formal dresses, not ', '9', ' of them.']);
    // the copy rule the README names: the stylesheet makes the status unselectable
    const css = readFileSync(process.cwd().endsWith('/ui') ? 'src/styles.css' : 'ui/src/styles.css', 'utf8');
    expect(/\.vzf-phrase-status \{[^}]*\buser-select: none;/.test(css)).toBe(true);
  });

  it('row 23: a `#s2` that only cites `#s2` does not draw the echo; its name reads it once', () => {
    const { container } = render(<ProseText text="see #s2 here" refs={[{ span: [4, 7], commit: 's2', check: { status: 'cites', at: 's2' } }]} />);
    const button = screen.getByRole('button', { name: '#s2 (cites #s2)' });
    const status = button.querySelector('.vzf-phrase-status')!;
    expect(status.classList.contains('vzf-sr-only')).toBe(true);
    expect(button.querySelectorAll('.vzf-phrase-status')).toHaveLength(1);
    expect(container.textContent!.match(/cites #s2/g)).toHaveLength(1);
    cleanup();
    // marked-up words: the phrase as the reader sees it is still `#s2`
    render(<ProseText markdown text="see **#s2** here" refs={[{ span: [4, 11], commit: 's2', check: { status: 'cites', at: 's2' } }]} />);
    expect(screen.getByRole('button', { name: '#s2 (cites #s2)' }).querySelector('.vzf-sr-only')).not.toBeNull();
    cleanup();
    // the other statuses are drawn even when the phrase is the commit's own mention
    for (const check of [
      { status: 'holds', recorded: 2, at: 's2' },
      { status: 'differs', recorded: 2, at: 's2' },
      { status: 'not-checked', at: 's2' },
      { status: 'not-held' },
      { status: 'off-branch', at: 's2' },
    ] as const) {
      const root = draw(commit(check), null, '#s2');
      expect(root.querySelector('.vzf-phrase-status')!.classList.contains('vzf-sr-only'), check.status).toBe(false);
      cleanup();
    }
    // other words citing it keep their drawn status
    expect(draw(commit({ status: 'cites', at: 's2' }), null, 'the start').querySelector('.vzf-sr-only')).toBeNull();
    cleanup();
    // marked-up children: the phrase is known only from `words`; without it nothing is assumed and the status is drawn
    const marked = (words?: string) =>
      render(
        <PhraseLink cited={commit({ status: 'cites', at: 's2' })} words={words}>
          <strong>#s2</strong>
        </PhraseLink>,
      ).container.querySelector('.vzf-phrase-status')!;
    expect(marked().classList.contains('vzf-sr-only')).toBe(false);
    cleanup();
    expect(marked('#s2').classList.contains('vzf-sr-only')).toBe(true);
  });

  it('honesty: only `holds` says "holds at", and a number from the record is printed only where it differs from the words', () => {
    for (const status of CHECK_STATUSES) {
      // every status handed a recorded number by hand: only the two that are about a count may print it
      const root = draw(commit({ status, recorded: 41, at: 's2', ...(status === 'not-checked' ? { reason: 'limit' as const } : {}) }));
      const text = root.textContent!;
      expect(/\bholds at\b/.test(text), status).toBe(status === 'holds');
      expect(text.includes('41'), status).toBe(status === 'differs'); // `holds` names the position; the number it confirms is the author's own
      cleanup();
    }
  });

  it('the accessible name carries the phrase and the sentence, and nothing announces a change', () => {
    const { container, rerender } = render(<ProseText text="eight formal dresses" refs={[{ span: [0, 20], commit: 's2', check: { status: 'holds', recorded: 8, at: 's2' } }]} />);
    expect(screen.getByRole('button', { name: 'eight formal dresses (holds at #s2)' })).toBeTruthy();
    rerender(<ProseText text="eight formal dresses" refs={[{ span: [0, 20], commit: 's2', check: { status: 'differs', recorded: 9, at: 's2' } }]} />);
    expect(screen.getByRole('button', { name: 'eight formal dresses (record holds 9 at #s2)' })).toBeTruthy();
    // the one status region is the press's (`./pressAnswer.ts`), empty until a press is refused: a changed check announces nothing
    expect([...container.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].map((el) => [el.getAttribute('data-vzf'), el.textContent])).toEqual([['press-refusal', '']]);
  });
});

describe('"here": the cursor stands at the cited commit', () => {
  it('rows 2, 4, 6, 7: a linked phrase whose position is the cursor is marked; plain words never are', () => {
    const here = (root: HTMLElement): boolean => root.getAttribute('aria-current') === 'true' && root.classList.contains('vzf-phrase-here');
    expect(here(draw(commit(), 's2'))).toBe(true);
    cleanup();
    expect(here(draw(commit(), 's1'))).toBe(false);
    cleanup();
    expect(here(draw(commit(), null))).toBe(false);
    cleanup();
    expect(draw(commit(), undefined).hasAttribute('aria-current')).toBe(false);
    cleanup();
    expect(here(draw(commit({ status: 'differs', recorded: 3, at: 's2' }), 's2'))).toBe(true);
    cleanup();
    expect(here(draw(commit({ status: 'not-held' }), 's2'))).toBe(false);
    cleanup();
    expect(here(draw({ span: [0, 1], commit: 's5', check: { status: 'off-branch', at: 's5' } }, 's5'))).toBe(false);
  });

  it('row 19: with no cursor passed, no commit, bookmark or saved phrase is "here"', () => {
    const refs: readonly ProseRefView[] = [
      { span: [0, 1], commit: 's2' },
      { span: [0, 1], commit: 's2', check: { status: 'holds', recorded: 8, at: 's2' } },
      { span: [0, 1], bookmark: 'b1', label: 'Start' },
      { span: [0, 1], bookmark: 'b1', label: 'Start', check: { status: 'cites', at: 's3' } },
      { span: [0, 1], saved: 'p1', label: 'coastal' },
      { span: [0, 1], saved: 'p1', label: 'coastal', check: { status: 'cites' } },
    ];
    for (const ref of refs) {
      const root = draw(ref);
      expect(root.hasAttribute('aria-current'), JSON.stringify(ref)).toBe(false);
      expect(root.classList.contains('vzf-phrase-here')).toBe(false);
      cleanup();
    }
  });

  it('row 20: a saved selection with a stray `at` at the cursor is not "here"', () => {
    const root = draw({ span: [0, 1], saved: 'p1', label: 'coastal', check: { status: 'cites', at: 's3' } }, 's3');
    expect(root.hasAttribute('aria-current')).toBe(false);
  });

  it('rows 11–15: only a commit ref can be "here": a bookmark never is, even when its check names the cursor; a saved selection never is', () => {
    const onBookmark = vi.fn();
    const { container } = render(
      <PhraseLink cited={{ span: [0, 1], bookmark: 'b1', label: 'Start' }} cursor="s3" onBookmark={onBookmark}>
        Start
      </PhraseLink>,
    );
    const button = container.querySelector('button')!;
    expect(button.hasAttribute('aria-current')).toBe(false);
    expect(button.hasAttribute('data-vzf-seek')).toBe(true);
    fireEvent.click(button);
    expect(onBookmark).toHaveBeenCalledWith('b1');
    cleanup();
    const cited = draw({ span: [0, 1], bookmark: 'b1', label: 'Start', check: { status: 'cites', at: 's3' } }, 's3');
    expect(cited.hasAttribute('aria-current')).toBe(false);
    expect(cited.querySelector('.vzf-phrase-status')!.textContent).toBe(' (cites #s3)');
    cleanup();
    expect(draw({ span: [0, 1], bookmark: 'b1', label: 'Start', check: { status: 'not-held' } }, 's3').textContent).toBe('eight formal dresses (cited bookmark "Start", not held)');
    cleanup();
    const onSaved = vi.fn();
    render(
      <PhraseLink cited={{ span: [0, 1], saved: 'p1', label: 'coastal', check: { status: 'cites' } }} cursor="s3" onSaved={onSaved}>
        coastal
      </PhraseLink>,
    );
    const saved = screen.getByRole('button', { name: 'coastal (cites saved selection "coastal")' });
    expect(saved.hasAttribute('aria-current')).toBe(false);
    expect(saved.hasAttribute('data-vzf-seek'), 'applying a saved selection is an act').toBe(false);
    fireEvent.click(saved);
    expect(onSaved).toHaveBeenCalledWith('p1');
  });

  it('row 13b: a bookmark on another path stays a live seek, its name and the path said beside it', () => {
    const onBookmark = vi.fn();
    render(
      <PhraseLink cited={{ span: [0, 1], bookmark: 'b2', named: 'Later', check: { status: 'off-branch', at: 's5' } }} cursor="s5" onBookmark={onBookmark}>
        later
      </PhraseLink>,
    );
    const button = screen.getByRole('button', { name: 'later (bookmark "Later" is on another path)' });
    expect(button.hasAttribute('data-vzf-seek')).toBe(true);
    expect(button.hasAttribute('aria-current')).toBe(false);
    expect(button.getAttribute('data-check')).toBe('off-branch');
    fireEvent.click(button);
    expect(onBookmark).toHaveBeenCalledWith('b2');
  });
});

describe("the words are the author's, drawn as text and drawn whole", () => {
  it('markup in the words is text, never HTML', () => {
    const root = draw(commit({ status: 'holds', recorded: 8, at: 's2' }), null, '<img src=x onerror=alert(1)> 8 rows');
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toBe('<img src=x onerror=alert(1)> 8 rows (holds at #s2)');
  });

  it('a phrase far longer than is sane is not cut: the number at its end is on the screen and in the name', () => {
    const words = `${'and then '.repeat(300)}1,204 orders`;
    render(<ProseText text={words} refs={[{ span: [0, words.length], commit: 's2', check: { status: 'holds', recorded: 1204, at: 's2' } }]} />);
    const button = screen.getByRole('button', { name: `${words} (holds at #s2)` });
    expect(button.textContent!.startsWith(words)).toBe(true);
  });
});
