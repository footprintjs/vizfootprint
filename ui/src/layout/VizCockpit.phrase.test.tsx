// @vitest-environment jsdom
/**
 * PRESENT MODE AND A CITED PHRASE, with the real components: a note cell
 * inside the cockpit's band. Present mode pauses acting and leaves navigation
 * working, by the marker the phrase carries (`data-vzf-seek`): a phrase that
 * goes to a commit or a bookmark keeps its tab stop and its click; one that
 * applies a saved selection, an act, is paused with every other act.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { VizCockpit, type CockpitChart } from './VizCockpit.js';
import { NoteCell } from '../notes/NoteCell.js';
import type { NoteView } from '../adapter/types.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const NOTE: NoteView = {
  id: 'n1',
  prose: [
    {
      slot: 'caption',
      text: 'There are 8 dresses, see Start and coastal.',
      status: 'current',
      changed: [],
      author: { kind: 'human' },
      levels: [],
      refs: [
        { span: [10, 11], commit: 's1', check: { status: 'holds', recorded: 8, at: 's1' } },
        { span: [25, 30], bookmark: 'b1', label: 'Start' },
        { span: [35, 42], saved: 'p1', label: 'coastal' },
      ],
    },
  ],
  proposals: [],
};

describe('Present mode and a cited phrase', () => {
  it('a commit or bookmark phrase keeps its tab stop and its click; a saved-selection phrase is paused', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 400);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 300);
    const onSeek = vi.fn();
    const onBookmark = vi.fn();
    const onSaved = vi.fn();
    const charts: CockpitChart[] = [{ id: 'note:n1', render: () => <NoteCell note={NOTE} world={{ commits: new Map(), bookmarks: new Map(), saved: new Map() }} linkables={[]} onDescribe={vi.fn()} onSeek={onSeek} onBookmark={onBookmark} onSaved={onSaved} readOnly /> }];
    const { container } = render(<VizCockpit readOnly charts={charts} />);
    const phrase = (sel: string): HTMLElement => container.querySelector(`button.vzf-phrase${sel}`) as HTMLElement;
    await waitFor(() => expect(phrase('[data-ref-saved="p1"]').getAttribute('tabindex')).toBe('-1'));
    for (const [sel, handler, id] of [
      ['[data-ref-commit="s1"]', onSeek, 's1'],
      ['[data-ref-bookmark="b1"]', onBookmark, 'b1'],
    ] as const) {
      const el = phrase(sel);
      expect(el.hasAttribute('tabindex'), `${sel} keeps its tab stop`).toBe(false);
      expect(el.hasAttribute('aria-disabled')).toBe(false);
      fireEvent.click(el);
      expect(handler).toHaveBeenCalledWith(id);
    }
    const saved = phrase('[data-ref-saved="p1"]');
    expect(saved.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(saved);
    expect(onSaved, 'applying a saved selection is an act, and acting is paused').not.toHaveBeenCalled();
  });
});
