// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import {
  appendFinding, WorkspaceArticle, type ResolveFigure, type WorkspaceFigure, type WorkspaceSlide,
} from './index.js';

afterEach(cleanup);

function figure(sheetId: string, revision: string, phrase: string, value: number): WorkspaceFigure {
  const label = sheetId + '-' + revision;
  return {
    citation: { sheetId, revision, sourceVersion: 'q1', commitId: 'c1', chartId: 'regions' },
    label, phrase, value, filters: 'All regions', period: 'Q1', measure: 'Total items', unit: 'boxes',
    render: lit => <span data-testid={label}>{lit ? 'on' : 'off'}</span>,
  };
}
const first = figure('orders', 'r1', 'East', 0);
const next = figure('orders', 'r2', 'West', 12);
const other = figure('returns', 'r1', 'East', 3);
const figures = [first, next, other];
const resolve: ResolveFigure = pin => figures.find(({ citation }) =>
  citation.sheetId === pin.sheetId && citation.revision === pin.revision &&
  citation.chartId === pin.chartId && citation.commitId === pin.commitId && citation.sourceVersion === pin.sourceVersion);
const saved = (id: string, text: string, ...items: WorkspaceFigure[]): WorkspaceSlide =>
  ({ id, text, citations: items.map(item => item.citation) });
const orders = saved('start', 'East recorded no orders.', first);
const revised = saved('update', 'The revision shows West in front.', next);
const returns = saved('return', 'East had returns.', other);

describe('appendFinding', () => {
  it('keeps earlier drafts and detaches both sets of pins from mutable host data', () => {
    const original = { ...first.citation, grant: 'transient' };
    const earlier = { ...orders, citations: [original] };
    const pin = { ...next.citation, extra: 'unsaved' };
    const addition = { ...revised, citations: [pin] };
    const draft = [earlier];
    const result: readonly WorkspaceSlide[] = appendFinding(draft, addition);
    expect(draft).toEqual([earlier]);
    expect(Object.isFrozen(result)).toBe(true);
    for (const slide of result) {
      expect(Object.isFrozen(slide)).toBe(true);
      expect(Object.isFrozen(slide.citations)).toBe(true);
      expect(Object.isFrozen(slide.citations[0])).toBe(true);
    }
    original.sheetId = 'changed';
    pin.revision = 'r3';
    earlier.citations.length = 0;
    addition.text = 'Edited after saving.';
    expect(result).toEqual([orders, revised]);
    expect(appendFinding(result, returns)).toEqual([orders, revised, returns]);
    expect(result).toEqual([orders, revised]);
  });

  it('refuses missing or reused IDs and incomplete evidence without extending the report', () => {
    const draft = appendFinding([], orders);
    for (const invalid of [
      { ...revised, id: ' ' }, { ...revised, id: orders.id }, { ...revised, text: ' ' },
      { ...revised, citations: [] }, { ...revised, citations: [{ ...next.citation, commitId: '' }] },
      { ...revised, citations: { 0: next.citation, length: 1 } as unknown as WorkspaceSlide['citations'] },
      { ...revised, citations: new Array(1) },
    ]) expect(() => appendFinding(draft, invalid)).toThrow();
    expect(draft).toEqual([orders]);
  });
});

function paragraph(text: string) {
  return screen.getByText((_, el) => el?.tagName === 'P' && el.textContent === text);
}
const link = (slide: WorkspaceSlide, name: string) => within(paragraph(slide.text)).getByRole('button', { name });
const states = () => figures.map(({ label }) => screen.queryByTestId(label)?.textContent);
const slides = [orders, revised, returns];

describe('WorkspaceArticle', () => {
  it('links words in each paragraph to that exact chart, sheet and revision with one temporary highlight', () => {
    const copy = JSON.parse(JSON.stringify(slides));
    render(<WorkspaceArticle slides={copy} resolve={resolve} />);
    const a = link(orders, 'East');
    const b = link(revised, 'West');
    const c = link(returns, 'East');
    expect(states()).toEqual(['off', 'off', 'off']);
    fireEvent.pointerEnter(a);
    expect(states()).toEqual(['on', 'off', 'off']);
    fireEvent.pointerLeave(a);
    expect(states()).toEqual(['off', 'off', 'off']);
    act(() => b.focus());
    expect(states()).toEqual(['off', 'on', 'off']);
    fireEvent.pointerEnter(c);
    expect(states()).toEqual(['off', 'off', 'on']);
    fireEvent.pointerLeave(c);
    expect(states()).toEqual(['off', 'on', 'off']);
    fireEvent.keyDown(b, { key: 'Escape' });
    expect(states()).toEqual(['off', 'off', 'off']);
    fireEvent.click(c);
    expect(document.activeElement).toBe(c);
    expect(states()).toEqual(['off', 'off', 'on']);
    fireEvent.blur(c);
    expect(states()).toEqual(['off', 'off', 'off']);
    expect(copy).toEqual(slides);
  });

  it('links exact phrases in sentence order and leaves absent, repeated and ambiguous words alone', () => {
    const pair = saved('pair', 'West passed East.', first, next);
    const repeated = saved('twice', 'East and East again.', first);
    const absent = saved('absent', 'Only east is lowercase.', first);
    const ambiguous = saved('both', 'East appears in both charts.', first, other);
    render(<WorkspaceArticle slides={[pair, repeated, absent, ambiguous]} resolve={resolve} />);
    expect(within(paragraph(pair.text)).getAllByRole('button').map(node => node.textContent)).toEqual(['West', 'East']);
    for (const single of [repeated, absent, ambiguous]) {
      expect(within(paragraph(single.text)).queryByRole('button')).toBeNull();
    }
  });

  it('does not link a word fragment or either side of an overlap, but still links an independent phrase', () => {
    const port = figure('inbound', 'r1', 'port', 9);
    const numbered = figure('outbound', 'r1', 'port 1', 1);
    const prefix = saved('prefix', 'Inspect port 10.', numbered);
    const suffix = saved('suffix', 'Read the report.', port);
    const overlap = saved('overlap', 'From port 1 to East.', port, numbered, first);
    const read: ResolveFigure = pin => [port, numbered, first].find(item => item.citation.sheetId === pin.sheetId);
    render(<WorkspaceArticle slides={[prefix, suffix, overlap]} resolve={read} />);
    for (const single of [prefix, suffix]) {
      expect(within(paragraph(single.text)).queryByRole('button')).toBeNull();
    }
    expect(within(paragraph(overlap.text)).getByRole('button').textContent).toBe('East');
    expect(screen.getAllByRole('figure')).toHaveLength(5);
  });

  it('hides a combined sentence and a mismatched revision without hiding another verified figure', () => {
    const pair = saved('pair', 'West passed East.', first, next);
    const mismatch: ResolveFigure = pin => pin.revision === 'r2' ? first : resolve(pin);
    const article = <WorkspaceArticle slides={[pair, returns]} resolve={mismatch} />;
    const view = render(article);
    for (const html of [view.container.innerHTML, renderToStaticMarkup(article)]) {
      expect(html).toContain(first.label);
      expect(html).toContain(other.label);
      expect(html).not.toMatch(/passed|West|orders-r2|12 boxes/);
    }
    expect(link(returns, 'East')).toBeTruthy();
  });

  it('withdraws the active finding on abort and never transfers its focus to a neighbor or a later grant', () => {
    const grant = new AbortController();
    const held: ResolveFigure = pin => pin.revision === 'r2' ? { ...next, signal: grant.signal } : resolve(pin);
    const view = render(<WorkspaceArticle slides={slides} resolve={held} />);
    fireEvent.focus(link(revised, 'West'));
    expect(states()).toEqual(['off', 'on', 'off']);
    act(() => grant.abort());
    expect(states()).toEqual(['off', undefined, 'off']);
    expect(view.container.textContent).not.toMatch(/revision|West|12 boxes/);
    fireEvent.pointerEnter(link(returns, 'East'));
    expect(states()).toEqual(['off', undefined, 'on']);
    fireEvent.pointerCancel(link(returns, 'East'));
    view.rerender(<WorkspaceArticle slides={slides} resolve={resolve} />);
    expect(states()).toEqual(['off', 'off', 'off']);
  });

  it('rechecks the current grant on hover and keeps an empty report readable', () => {
    let allowed = true;
    const read: ResolveFigure = pin => !allowed && pin.sheetId === 'returns' ? undefined : resolve(pin);
    const view = render(<WorkspaceArticle slides={slides} resolve={read} />);
    const target = link(returns, 'East');
    allowed = false;
    fireEvent.pointerEnter(target);
    expect(states()).toEqual(['off', 'off', undefined]);
    expect(view.container.textContent).not.toContain('had returns');
    expect(link(orders, 'East')).toBeTruthy();
    view.rerender(<WorkspaceArticle slides={[]} resolve={read} />);
    expect(screen.getByText('No saved findings yet.')).toBeTruthy();
  });
});

it('withholds a combined sentence when an address is a sparse array hole', () => {
  const citations = [first.citation, next.citation];
  delete citations[1];
  const slide = { id: 'gap', text: 'A second source confirmed this.', citations };
  const html = renderToStaticMarkup(<WorkspaceArticle slides={[slide]} resolve={resolve} />);
  expect(html).not.toContain(slide.text);
  expect(html).toContain('Saved figure 2 is unavailable.');
});

it('puts one chart beside its paragraph where space permits and a pair below it', () => {
  const pair = saved('together', 'West passed East.', first, next);
  render(<WorkspaceArticle slides={[orders, pair]} resolve={resolve} />);
  const [single, many] = screen.getAllByRole('article');
  expect(single!.style.display).toBe('grid');
  expect(single!.style.gridTemplateColumns).toMatch(/auto-fit.*minmax.*100%/);
  expect(many!.style.display).not.toBe('grid');
  expect(within(many!).getAllByRole('figure')).toHaveLength(2);
  const east = link(orders, 'East');
  expect(east.getAttribute('aria-description')).toContain(first.label);
  expect(east.getAttribute('aria-pressed')).toBe('false');
  act(() => east.focus());
  expect(east.getAttribute('aria-pressed')).toBe('true');
  fireEvent.keyDown(east, { key: 'Escape' });
  expect(east.getAttribute('aria-pressed')).toBe('false');
});
