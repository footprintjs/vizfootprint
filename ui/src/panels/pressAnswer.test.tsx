// @vitest-environment jsdom
/**
 * A PRESS THAT CANNOT MOVE SAYS WHY (`./pressAnswer.ts`, through `ProseText`).
 *
 * | the host's door answers | the text shows |
 * |---|---|
 * | nothing (`undefined`), or not an answer's shape | nothing, as before |
 * | `{ ok: true, … }` | nothing; an earlier refusal goes |
 * | `{ ok: false, sentence }`, at once or later | the sentence, as said, until the next press |
 * | a throw, or a rejection | "the press failed" (no claim about what moved), and the error reported (`reportError`, else `console.error`) |
 * | an earlier press answered after a later one | the later press's answer only |
 * | no door | the phrase's press asks nothing |
 * | before any press | the (empty) `role="status"` region is already there, so a reader announces what is put in it |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { ProseText } from './ProseText.js';
import { PRESS_FAILED, refusalOf } from './pressAnswer.js';
import type { ProseRefView } from '../adapter/types.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const TEXT = 'the spike and the mark and coastal';
const REFS: readonly ProseRefView[] = [
  { span: [4, 9], commit: 's2' },
  { span: [18, 22], bookmark: 'b1', label: 'mark' },
  { span: [27, 34], saved: 'p1', label: 'coastal' },
];
const said = (c: HTMLElement) => c.querySelector('[data-vzf="press-refusal"]')!.textContent || null;
const press = (c: HTMLElement, words: string) => fireEvent.click([...c.querySelectorAll<HTMLElement>('button.vzf-phrase')].find((b) => b.textContent === words)!);

describe('refusalOf', () => {
  it.each([
    [undefined, undefined],
    [null, undefined],
    ['no', undefined],
    [{ ok: true }, undefined],
    [{ ok: false }, undefined],
    [{ ok: false, sentence: 3 }, undefined],
    [{ ok: false, sentence: 'no commit "s9" to seek to' }, 'no commit "s9" to seek to'],
  ])('%j → %j', (answer, sentence) => {
    expect(refusalOf(answer)).toBe(sentence);
  });
});

describe('a press on a cited phrase, answered', () => {
  it('a refusal at once is shown as said; a later press that moves takes it away; a door that answers nothing shows nothing', () => {
    const onSeek = vi.fn().mockReturnValueOnce({ ok: false, sentence: 'no commit "s2" to seek to' }).mockReturnValueOnce({ ok: true });
    const { container } = render(<ProseText text={TEXT} refs={REFS} onSeek={onSeek} onBookmark={() => undefined} />);
    expect(said(container)).toBeNull();
    press(container, 'spike');
    expect([onSeek.mock.calls[0]![0], said(container)]).toEqual(['s2', ' no commit "s2" to seek to']);
    expect(container.querySelector('[data-vzf="press-refusal"]')!.getAttribute('role')).toBe('status');
    press(container, 'spike');
    expect(said(container)).toBeNull();
    press(container, 'mark');
    expect(said(container)).toBeNull();
  });

  it('a refusal that arrives later is shown; a rejection and a throw say only that the press failed, and the error is reported', async () => {
    const reported: unknown[] = [];
    vi.stubGlobal('reportError', (e: unknown) => reported.push(e));
    let refuse!: (a: unknown) => void;
    const onSaved = vi.fn(() => new Promise((resolve) => (refuse = resolve)));
    const onBookmark = vi.fn().mockRejectedValueOnce(new Error('the server did not answer')).mockRejectedValueOnce('offline');
    const onSeek = vi.fn().mockImplementationOnce(() => { throw new Error('no session'); }).mockImplementationOnce(() => { throw 'down'; });
    const { container } = render(<ProseText text={TEXT} refs={REFS} onSeek={onSeek} onBookmark={onBookmark} onSaved={onSaved} />);
    press(container, 'coastal');
    expect(said(container)).toBeNull();
    await act(async () => refuse({ ok: false, sentence: 'no saved selection "p1" is held' }));
    expect(said(container)).toBe(' no saved selection "p1" is held');
    press(container, 'mark');
    await act(async () => {});
    expect(said(container)).toBe(` ${PRESS_FAILED}`);
    press(container, 'mark');
    await act(async () => {});
    expect(said(container)).toBe(` ${PRESS_FAILED}`);
    press(container, 'spike');
    expect(said(container)).toBe(` ${PRESS_FAILED}`);
    press(container, 'spike');
    expect(said(container)).toBe(` ${PRESS_FAILED}`);
    expect(PRESS_FAILED).toBe('the press failed');
    expect(reported).toEqual([new Error('the server did not answer'), 'offline', new Error('no session'), 'down']);
  });

  it('with no reportError on the host, the error goes to console.error; a stale press that fails is reported and says nothing', async () => {
    vi.stubGlobal('reportError', undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const answers: ((a: unknown) => void)[] = [];
    const fails: ((e: unknown) => void)[] = [];
    const onSeek = vi.fn(() => new Promise((resolve, reject) => (answers.push(resolve), fails.push(reject))));
    const { container } = render(<ProseText text={TEXT} refs={REFS} onSeek={onSeek} />);
    press(container, 'spike');
    press(container, 'spike');
    await act(async () => answers[1]!({ ok: true }));
    await act(async () => fails[0]!(new Error('late')));
    expect(said(container)).toBeNull();
    expect(error.mock.calls).toEqual([[new Error('late')]]);
  });

  it('the status region is there before any press, empty, so a screen reader announces the words put in it', () => {
    const { container } = render(<ProseText text={TEXT} refs={REFS} onSeek={() => undefined} />);
    const region = container.querySelector('[data-vzf="press-refusal"]')!;
    expect([region.getAttribute('role'), region.textContent]).toEqual(['status', '']);
  });

  it('only the latest press is heard: an earlier press answered after it says nothing', async () => {
    const answers: ((a: unknown) => void)[] = [];
    const onSeek = vi.fn(() => new Promise((resolve) => answers.push(resolve)));
    const { container } = render(<ProseText text={TEXT} refs={REFS} onSeek={onSeek} />);
    press(container, 'spike');
    press(container, 'spike');
    await act(async () => answers[1]!({ ok: true }));
    await act(async () => answers[0]!({ ok: false, sentence: 'stale' }));
    expect(said(container)).toBeNull();
  });
});
