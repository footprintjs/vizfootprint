// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { mapPollState, type RawPollState } from '../adapter/sessionView.js';
import { BookmarkModal, type BookmarkModalProps } from './BookmarkModal.js';
import type { TimeTravelBarProps } from './TimeTravelBar.js';
import { RawBar } from './rawBar.test.helper.js';

afterEach(cleanup);

describe('BookmarkModal — the small glass prompt', () => {
  it('renders nothing while closed', () => {
    const { container } = render(<BookmarkModal open={false} commitId="b" onSave={() => {}} onClose={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('autofocuses the name field and shows which commit the flag will mark', () => {
    render(<BookmarkModal open commitId="b" commitLabel="price ∈ [40, 60]" onSave={() => {}} onClose={() => {}} />);
    const input = screen.getByLabelText('bookmark name');
    expect(document.activeElement).toBe(input);
    const target = document.querySelector('.vzf-bookmark-target')!;
    expect(target.textContent).toContain('marks commit #b');
    expect(target.textContent).toContain('price ∈ [40, 60]');
  });

  it('names the step in place of the commit when it is given one', () => {
    render(<BookmarkModal open commitId="note-after-b" step={3} commitLabel="category = Formal" onSave={() => {}} onClose={() => {}} />);
    expect(document.querySelector('.vzf-bookmark-target')?.textContent).toBe('marks step 3 — category = Formal');
  });

  it('omits the commit label when none is known, and falls back to plain wording with no cursor', () => {
    const { rerender } = render(<BookmarkModal open commitId="b" onSave={() => {}} onClose={() => {}} />);
    expect(document.querySelector('.vzf-bookmark-target')?.textContent).toBe('marks commit #b');
    rerender(<BookmarkModal open commitId={null} onSave={() => {}} onClose={() => {}} />);
    expect(document.querySelector('.vzf-bookmark-target')?.textContent).toBe('marks the latest commit');
  });

  it('Enter commits the trimmed name and closes', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<BookmarkModal open commitId="b" onSave={onSave} onClose={onClose} />);
    const input = screen.getByLabelText('bookmark name');
    fireEvent.change(input, { target: { value: '  before cluster  ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSave).toHaveBeenCalledWith('before cluster');
    expect(onClose).toHaveBeenCalled();
  });

  it('other keys in the field do nothing; the Save button also commits', () => {
    const onSave = vi.fn();
    render(<BookmarkModal open commitId="b" defaultName="bookmark-3" onSave={onSave} onClose={() => {}} />);
    const input = screen.getByLabelText('bookmark name');
    fireEvent.keyDown(input, { key: 'a' });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'my bookmark' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
    expect(onSave).toHaveBeenCalledWith('my bookmark');
  });

  it('an empty name falls back to defaultName, and to "bookmark" without one', () => {
    const onSave = vi.fn();
    const { rerender } = render(<BookmarkModal open commitId="b" defaultName="bookmark-3" onSave={onSave} onClose={() => {}} />);
    expect((screen.getByLabelText('bookmark name') as HTMLInputElement).placeholder).toBe('bookmark-3');
    fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
    expect(onSave).toHaveBeenLastCalledWith('bookmark-3');
    rerender(<BookmarkModal open commitId="b" onSave={onSave} onClose={() => {}} />);
    expect((screen.getByLabelText('bookmark name') as HTMLInputElement).placeholder).toBe('name this point');
    fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
    expect(onSave).toHaveBeenLastCalledWith('bookmark');
  });

  it('Cancel closes without saving', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<BookmarkModal open commitId="b" onSave={onSave} onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('reopening presents a FRESH field (a stale draft never leaks into the next prompt)', () => {
    const { rerender } = render(<BookmarkModal open commitId="b" onSave={() => {}} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('bookmark name'), { target: { value: 'draft' } });
    rerender(<BookmarkModal open={false} commitId="b" onSave={() => {}} onClose={() => {}} />);
    rerender(<BookmarkModal open commitId="b" onSave={() => {}} onClose={() => {}} />);
    expect((screen.getByLabelText('bookmark name') as HTMLInputElement).value).toBe('');
  });
});

// ── the bar-level wiring: ⚑ opens the modal in 'modal' naming mode ────────────
const RAW: RawPollState = {
  records: [
    { id: 'r', parent: null, viewId: 'scatter', kind: 'interval', field: 'price', value: [0, 100], cause: { requestedBy: 'user' } },
    { id: 'b', parent: 'r', viewId: 'scatter', kind: 'interval', field: 'price', value: [40, 60], cause: { requestedBy: 'user' } },
  ],
  bookmarks: [{ label: 'start', commitId: 'r', ts: 10, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }],
  branches: [{ tip: 'b', length: 2, actor: 'user', active: true }],
  cursor: 'b',
  head: 'b',
};
const S = mapPollState(RAW);

describe('TimeTravelBar — bookmark naming always rides the modal', () => {
  it('there is no inline composer; the flag button opens the glass prompt naming the step in view', () => {
    const { container } = render(<RawBar commits={S.commits} cursor="b" head="b" bookmarks={S.bookmarks} />);
    expect(container.querySelector('.vzf-bookmark-input')).toBeNull(); // the inline field never existed here
    fireEvent.click(container.querySelector('[data-vzf="bookmark-open"]')!);
    expect(document.querySelector('[data-vzf-modal="bookmark"]')).not.toBeNull();
    expect(document.querySelector('.vzf-bookmark-target')?.textContent).toMatch(/^marks step 2 — /);
  });

  it('naming through the modal fires onNameBookmark and closes; the default name is cp-N', () => {
    const onNameBookmark = vi.fn();
    const { container } = render(
      <RawBar commits={S.commits} cursor="b" head="b" bookmarks={S.bookmarks} onNameBookmark={onNameBookmark} />,
    );
    fireEvent.click(container.querySelector('[data-vzf="bookmark-open"]')!);
    const input = screen.getByLabelText('bookmark name');
    expect((input as HTMLInputElement).placeholder).toBe('bookmark-2'); // 1 bookmark exists
    fireEvent.change(input, { target: { value: 'zoomed in' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onNameBookmark).toHaveBeenCalledWith('zoomed in');
    expect(document.querySelector('[data-vzf-modal="bookmark"]')).toBeNull();
  });

  it('saving without an onNameBookmark handler is a safe no-op (still closes)', () => {
    const { container } = render(<RawBar commits={S.commits} cursor="b" head="b" bookmarks={S.bookmarks} />);
    fireEvent.click(container.querySelector('[data-vzf="bookmark-open"]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
    expect(document.querySelector('[data-vzf-modal="bookmark"]')).toBeNull();
  });

  it('naming a bookmark is off while presenting, and says why', () => {
    const { container } = render(<RawBar presenting commits={S.commits} cursor="b" head="b" bookmarks={S.bookmarks} />);
    const open = container.querySelector<HTMLButtonElement>('[data-vzf="bookmark-open"]')!;
    expect(open.disabled).toBe(true);
    expect(open.title).toBe('Naming a bookmark is off while presenting');
  });
});

it('accepts a legacy callback returning the array length and closes after a single save', () => {
  const names: string[] = [];
  // Both public callback types used to accept callbacks with incidental return values.
  const save: BookmarkModalProps['onSave'] = label => names.push(label);
  const onNameBookmark: TimeTravelBarProps['onNameBookmark'] = save;
  render(<RawBar commits={[]} cursor={null} head={null} onNameBookmark={onNameBookmark} />);
  fireEvent.click(screen.getByLabelText('Bookmark this step'));
  const input = screen.getByLabelText('bookmark name');
  fireEvent.change(input, { target: { value: 'first view' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(names).toEqual(['first view']);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByLabelText('bookmark name')).toBeNull();
});

it('waits for legacy asynchronous saves while ignoring their incidental result', async () => {
  const names: string[] = [];
  const onClose = vi.fn();
  render(<BookmarkModal open commitId="b" onSave={async label => names.push(label)} onClose={onClose} />);
  fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
  expect(onClose).not.toHaveBeenCalled();
  await screen.findByRole('button', { name: 'Save bookmark' });
  expect(names).toEqual(['bookmark']);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('keeps rejected names editable, announces the refusal and closes only after a confirmed retry', async () => {
  const onClose = vi.fn();
  const onSave = vi.fn().mockReturnValueOnce('Name is in use').mockReturnValueOnce('')
    .mockResolvedValueOnce({ ok: false, sentence: 'Not permitted' }).mockReturnValueOnce({ ok: false, sentence: '' })
    .mockRejectedValueOnce(Error('internal')).mockResolvedValueOnce({ ok: true });
  render(<BookmarkModal open commitId="b" onSave={onSave} onClose={onClose} />);
  const input = screen.getByLabelText<HTMLInputElement>('bookmark name');
  fireEvent.change(input, { target: { value: 'kept' } });
  const press = () => fireEvent.click(screen.getByRole('button', { name: 'Save bookmark' }));
  for (const message of ['Name is in use', 'could not be confirmed', 'Not permitted', 'could not be confirmed', 'could not be confirmed']) {
    press();
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(input.value).toBe('kept');
    expect(onClose).not.toHaveBeenCalled();
  }
  press();
  await screen.findByRole('button', { name: 'Save bookmark' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('consumes one pending save and ignores its reply after cancel and reopen', async () => {
  let resolve!: () => void;
  const onSave = vi.fn(() => new Promise<void>(r => { resolve = r; }));
  const onClose = vi.fn();
  const modal = (open: boolean) => <BookmarkModal open={open} commitId="b" onSave={onSave} onClose={onClose} />;
  const dialog = render(modal(true));
  const input = screen.getByLabelText('bookmark name');
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSave).toHaveBeenCalledTimes(1);
  dialog.rerender(modal(false));
  dialog.rerender(modal(true));
  resolve();
  await Promise.resolve();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('hiding the bookmark control retires the open dialog as well', () => {
  const bar = (showBookmark: boolean) => <RawBar commits={[]} cursor={null} head={null} showBookmark={showBookmark} />;
  const page = render(bar(true));
  fireEvent.click(screen.getByLabelText('Bookmark this step'));
  expect(screen.getByLabelText('bookmark name')).toBeTruthy();
  page.rerender(bar(false));
  expect(screen.queryByLabelText('Bookmark this step')).toBeNull();
  page.rerender(bar(true));
  expect(screen.queryByLabelText('bookmark name')).toBeNull();
});
