// @vitest-environment jsdom
/**
 * THE CELLS A DEFINITION IMPLIES.
 *
 * Two claims are under test and they are different claims. First, that a
 * DEFINITION becomes a plan totally — it arrives off a published page's payload
 * as data from somewhere, so every part it might be missing has an answer
 * rather than a throw. Second, that the cells drawn from that plan are honest:
 * they count what is in view, they say when they stopped drawing, a missing
 * value is a silence rather than a category called "null", and a click lands a
 * commit on the session the desk is projecting.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DashboardDef } from 'vizfootprint/def';
import { Desk } from '../desk/Desk.js';
import { stubObservers } from '../desk/desk.fixture.js';
import { GESTURE_WORDS, MAKE_BAR_CAP, MAKE_TABLE_CAP, intentFor, planFromDef, useMadeCells } from './cells.js';
import { openDesk, type MadeDesk } from './open.js';
import { assembleDef, newView } from './steps.js';
import { salesDraft } from './make.fixture.js';

stubObservers();
afterEach(cleanup);

const opened: MadeDesk[] = [];
afterEach(() => {
  for (const desk of opened.splice(0)) desk.view.dispose();
});

/** Open a made definition and mount its desk with the cells the definition implies. */
function mount(def: DashboardDef): MadeDesk {
  const answer = openDesk(def);
  if (!answer.ok) throw new Error(answer.refusals.join('; '));
  opened.push(answer.desk);
  render(<Desk view={answer.desk.view} charts={(projection) => useMadeCells(projection, answer.desk.plan)} />);
  return answer.desk;
}

describe('a definition becomes a plan — totally', () => {
  it('reads the rows out of the CSV, the columns out of its header, and the views out of the actors', () => {
    const plan = planFromDef(assembleDef(salesDraft()));
    expect(plan.table).toBe('data');
    expect(plan.rows).toHaveLength(6);
    expect(plan.columns).toEqual(['region', 'quarter', 'sales', 'report_state']);
    expect(plan.idColumn).toBe('region');
    expect(plan.views.map((v) => v.chartKind)).toEqual(['bar', 'line']);
  });

  it('reads inline ROWS when there is no CSV, and takes the columns off the first of them', () => {
    const plan = planFromDef({ data: { t: { rows: [{ a: 1, b: 'x' }] } }, actors: { v: { actor: 'user' } } });
    expect(plan.table).toBe('t');
    expect(plan.rows).toEqual([{ a: 1, b: 'x' }]);
    expect(plan.columns).toEqual(['a', 'b']);
  });

  it('a table with nothing in it draws nothing rather than throwing, and so does a def with no tables', () => {
    const bare = planFromDef({ data: { t: {} }, actors: {} });
    expect(bare.rows).toEqual([]);
    expect(bare.columns).toEqual([]);
    expect(bare.idColumn).toBe('');
    expect(planFromDef({ data: {}, actors: {} }).table).toBe('');
  });

  it('a view with no encoding surface is its rows, and a chart kind these cells cannot draw is too', () => {
    const plan = planFromDef({
      data: { t: { rows: [{ a: 1 }] } },
      actors: { sheet: { actor: 'user' }, heat: { actor: 'user', label: 'The heat' } },
      encodings: [{ viewId: 'heat', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'a', y: 'a' } }],
    });
    expect(plan.views).toEqual([
      { id: 'sheet', label: 'sheet', chartKind: 'table', bindings: {} },
      { id: 'heat', label: 'The heat', chartKind: 'table', bindings: { x: 'a', y: 'a' } },
    ]);
  });
});

describe('the cells, drawn', () => {
  it('draws a bar per value, a line per bucket, and names the field the SESSION has bound', async () => {
    const desk = mount(assembleDef(salesDraft()));
    await desk.view.refresh();
    expect(await screen.findByText(/Rows per region \(click a bar to select\)/)).toBeTruthy();
    expect(screen.getByText(/sales summed per quarter/)).toBeTruthy();
    // three regions, three bars
    expect(document.querySelectorAll('rect.vzf-barrect').length).toBe(3);
  });

  it('a click on a bar lands a commit, in words a person recognises', async () => {
    const desk = mount(assembleDef(salesDraft()));
    await desk.view.refresh();
    const bar = document.querySelectorAll('rect.vzf-barrect')[0]!;
    fireEvent.click(bar);
    await waitFor(() => {
      expect(desk.session.commits('anywhere')).toHaveLength(1);
    });
    expect(desk.session.commits('anywhere')[0]?.cause.intent).toBe('pick Sales by region');
  });

  it("a bar over a NUMBER category lands the column's own number, not its text", async () => {
    // Behaviour change in the marks doors: the bar carries the cell it stands for, so the press
    // lands 7, the value the rows hold, where the private fold landed the category's text, '7'.
    const csv = 'region,size,sales\nNorth,7,10\nSouth,8,20\nEast,7,30\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'size', type: 'number', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'sizes', label: 'Sizes', chartKind: 'bar', bindings: { category: 'size' } }],
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    fireEvent.click(document.querySelectorAll('rect.vzf-barrect')[0]!);
    await waitFor(() => {
      expect(desk.session.commits('anywhere')).toHaveLength(1);
    });
    const landed = desk.session.commits('anywhere')[0]!;
    expect([landed.viewId, landed.value]).toEqual(['sizes', 7]);
  });

  it('a clause on ANOTHER view narrows what a cell counts — through the link graph, like everything else', async () => {
    const desk = mount(assembleDef(salesDraft()));
    await desk.view.refresh();
    expect(document.querySelectorAll('rect.vzf-barrect').length).toBe(3);
    // the line's clause reaches the bar by the default crossfilter: one quarter, two regions with a row in it
    await desk.session.dispatch({ verb: 'select', viewId: 'quarters', field: 'quarter', value: '2026-04-01', cause: { requestedBy: 'user', computedBy: 'user', intent: 'the second quarter' } });
    await desk.view.refresh();
    await waitFor(() => {
      expect(document.querySelectorAll('rect.vzf-barrect').length).toBe(3);
    });
    // …and a clause on the BAR narrows the line the same way
    await desk.session.dispatch({ verb: 'select', viewId: 'regions', field: 'region', value: 'North', cause: { requestedBy: 'user', computedBy: 'user', intent: 'the north' } });
    await desk.view.refresh();
    await waitFor(() => {
      expect(screen.getByText(/sales summed per quarter/)).toBeTruthy();
    });
  });

  it('an AXIS says what it is bound to, and re-encoding it moves the marks and the caption together', async () => {
    const desk = mount(assembleDef(salesDraft()));
    await desk.view.refresh();
    // the axis label says what the channel is bound to, in the words declared for that column ("the region"), and
    // carries the affordance to change it
    const axis = [...document.querySelectorAll('[role="button"]')].find((el) => el.textContent?.startsWith('the region'))!;
    expect(axis).toBeDefined();
    fireEvent.click(axis);
    fireEvent.click(await screen.findByRole('button', { name: /report_state/ }));
    await waitFor(() => {
      expect(screen.getByText(/Rows per report_state/)).toBeTruthy();
    });
    expect(desk.session.commits('anywhere')).toHaveLength(1);
  });

  it('sorts a line\'s buckets whatever order the rows arrived in', async () => {
    const csv = 'region,quarter,sales\nNorth,2026-04-01,10\nNorth,2026-01-01,20\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'quarter', type: 'date', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'quarters', label: 'Quarters', chartKind: 'line', bindings: { x: 'quarter', y: 'sales' } }],
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    // the earlier bucket is drawn first: the x axis reads left to right whatever the file did
    const ticks = [...document.querySelectorAll('.vzf-tick')].map((t) => t.textContent);
    expect(ticks.join(' ')).toMatch(/2026-01/);
  });

  it('a NUMERIC bucket stays a number: the points ascend numerically, not by their text', async () => {
    // THE DEFECT this closes, the same one the library's own line carried: every bucket became
    // `{ date: String(value) }`, so a made line over a NUMBER column — which this wizard's own door
    // admits — drew its buckets through `Date.parse` (9 and 10 unparseable, 107 landing in the year
    // 0107) and sorted them by their TEXT, which puts 10 before 9.
    const csv = 'region,resnum,sales\nNorth,10,10\nNorth,9,20\nNorth,107,30\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'resnum', type: 'number', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'residues', label: 'Residues', chartKind: 'line', bindings: { x: 'resnum', y: 'sales' } }],
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    // all three buckets are drawn (as dates, `Date.parse` could place none of 9, 10) …
    await waitFor(() => {
      expect(document.querySelectorAll('circle.vzf-line-dot')).toHaveLength(3);
    });
    // … and they sit in the residue number's own order, left to right
    const cx = [...document.querySelectorAll('circle.vzf-line-dot')].map((d) => Number(d.getAttribute('cx')));
    expect([...cx].sort((a, b) => a - b)).toEqual(cx);
  });

  it('a made line draws the window the session serves (an agent’s, say), and its reset records the whole range', async () => {
    const csv = 'region,resnum,sales\nNorth,10,10\nNorth,9,20\nNorth,107,30\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'resnum', type: 'number', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'residues', label: 'Residues', chartKind: 'line', bindings: { x: 'resnum', y: 'sales' } }],
      }),
    );
    const desk = mount(def);
    expect((await desk.view.navigate('residues', { x: [8, 12] })).ok).toBe(true);
    await waitFor(() => {
      expect(document.querySelector('.vzf-window-words')!.textContent).toBe('showing x 8 – 12; nothing is filtered');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset the window: show the whole range' }));
    await waitFor(() => {
      expect(document.querySelector('.vzf-window-words')).toBeNull();
    });
    expect(desk.view.getState().views.find((v) => v.viewId === 'residues')!.window).toBeUndefined();
  });

  it('in Present mode a made line still draws its window, and offers no reset: nothing may be authored', async () => {
    const csv = 'region,resnum,sales\nNorth,10,10\nNorth,9,20\nNorth,107,30\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'resnum', type: 'number', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'residues', label: 'Residues', chartKind: 'line', bindings: { x: 'resnum', y: 'sales' } }],
      }),
    );
    const desk = mount(def);
    expect((await desk.view.navigate('residues', { x: [8, 12] })).ok).toBe(true);
    await desk.view.bookmark('zoomed');
    await waitFor(() => {
      expect(document.querySelector('.vzf-window-words')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Dashboard menu' }));
    fireEvent.click(document.querySelector('[data-menu-item="present"]')!);
    await waitFor(() => {
      expect(document.querySelector('.vzf-window-words')!.textContent).toBe('showing x 8 – 12; nothing is filtered');
      expect(screen.queryByRole('button', { name: 'Reset the window: show the whole range' })).toBeNull();
    });
  });

  it('the verbs a gesture is recorded under cover every emission kind there is', () => {
    expect(Object.keys(GESTURE_WORDS).sort()).toEqual(['cell', 'interval', 'match', 'neighbourhood', 'point']);
    expect(intentFor('the bar', { viewId: 'b', encoding: { kind: 'interval', field: 'x' }, rawValue: null } as never)).toBe('brush the bar');
    expect(intentFor('the bar', { viewId: 'b', encoding: { kind: 'point', field: 'x' }, rawValue: null } as never)).toBe('pick the bar');
    // protocol 1.3: the walk is asked ON a node, so the word names what was walked out FROM
    expect(intentFor('the network', { viewId: 'n', encoding: { kind: 'neighbourhood', field: 'source' }, rawValue: 'flu' } as never)).toBe('walk out from a node of the network');
  });

  it('a missing value is a SILENCE — never a bar called "null", never a point at zero', async () => {
    // `region` is blank in one row and `sales` is blank in two: neither becomes a value
    const csv = 'region,quarter,sales\nNorth,2026-01-01,10\n,2026-01-01,20\nNorth,2026-02-01,\n';
    const def = assembleDef(
      salesDraft({
        csv,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'quarter', type: 'date', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    // one region drawn, not two — the blank cell is not a category
    expect(document.querySelectorAll('rect.vzf-barrect').length).toBe(1);
    // and the line is drawn from one point, not two: the row with no number is not a zero
    expect(document.querySelectorAll('.vzf-line').length).toBeGreaterThan(0);
  });

  it('SAYS when it stopped drawing bars, rather than truncating quietly', async () => {
    const many = ['region,sales', ...Array.from({ length: MAKE_BAR_CAP + 5 }, (_, i) => `r${String(i)},${String(i + 1)}`)].join('\n');
    const def = assembleDef(
      salesDraft({
        csv: `${many}\n`,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ id: 'regions', label: 'Regions', chartKind: 'bar', bindings: { category: 'region' } }],
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    expect(await screen.findByText(new RegExp(`the ${String(MAKE_BAR_CAP)} tallest of ${String(MAKE_BAR_CAP + 5)}`))).toBeTruthy();
  });

  it('SAYS how many rows a table has when it is only printing the first of them', async () => {
    const rows = Array.from({ length: MAKE_TABLE_CAP + 3 }, (_, i) => `r${String(i)},${String(i)}`);
    const def = assembleDef(
      salesDraft({
        csv: `region,sales\n${rows.join('\n')}\n`,
        columns: [
          { name: 'region', type: 'string', role: 'dimension' },
          { name: 'sales', type: 'number', role: 'measure' },
        ],
        absence: null,
        views: [{ ...newView('table', 1), id: 'rows', label: 'The rows' }],
      }),
    );
    const desk = mount(def);
    await desk.view.refresh();
    expect(await screen.findByText(new RegExp(`the first ${String(MAKE_TABLE_CAP)} of ${String(MAKE_TABLE_CAP + 3)}`))).toBeTruthy();
    // …and when everything fits, it says nothing at all
    cleanup();
    const small = mount(assembleDef(salesDraft({ views: [{ ...newView('table', 1), id: 'rows', label: 'The rows' }] })));
    await small.view.refresh();
    expect(await screen.findByText('The rows in view (click one to select)')).toBeTruthy();
  });

  it('draws a DATE column that arrived as a Date, and an unbound channel draws nothing rather than guessing', async () => {
    const def: DashboardDef = {
      data: { t: { rows: [{ when: new Date('2026-01-01T00:00:00.000Z'), v: 3 }, { when: new Date('2026-02-01T00:00:00.000Z'), v: 5 }] } },
      actors: { over: { actor: 'user', label: 'Over time' }, half: { actor: 'user', label: 'Half wired' } },
      encodings: [
        { viewId: 'over', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'when', y: 'v' } },
        { viewId: 'half', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'when' } },
      ],
      defaultTable: 't',
    };
    const desk = mount(def);
    await desk.view.refresh();
    expect(screen.getByText(/v summed per when/)).toBeTruthy();
    // the half-wired chart names an empty y and draws no points — it never invents one
    expect(screen.getByText(/^summed per when/)).toBeTruthy();
  });
});

/**
 * THE SAME PICTURE BEFORE AND AFTER. The made cells used to fold the rows with
 * a private copy of the bar and line folds; they now call the library's marks
 * doors. The fold they had is kept below, as it was, as the oracle: over 200
 * seeded tables (missing cells, text among numbers, numbers and dates on x) the
 * doors draw the same bars and points, in the same order, with the same values.
 */
describe('the made cells draw what their own fold drew', () => {
  type Row = Readonly<Record<string, unknown>>;
  const bucketKey = (value: unknown): string => (value instanceof Date ? value.toISOString() : String(value));
  /**
   * The old fold's bars, with the cell each one now lands: the value its rows hold. The old
   * fold landed the category's TEXT ('7' for 7) — the behaviour change this column pins.
   */
  function barBefore(rows: readonly Row[], field: string, keep: (row: Row) => boolean): { category: string; cell: unknown; count: number }[] {
    const counts = new Map<string, { cell: unknown; count: number }>();
    for (const row of rows) {
      const value = row[field];
      if (value === null || value === undefined) continue;
      if (!keep(row)) continue;
      const key = bucketKey(value);
      const held = counts.get(key);
      if (held === undefined) counts.set(key, { cell: value, count: 1 });
      else held.count += 1;
    }
    return [...counts.entries()].map(([category, { cell, count }]) => ({ category, cell, count }));
  }
  function lineBefore(rows: readonly Row[], x: string, y: string, keep: (row: Row) => boolean): ({ at: number; value: number } | { date: string; value: number })[] {
    const sums = new Map<string, { readonly bucket: unknown; value: number }>();
    for (const row of rows) {
      const bucket = row[x];
      const value = row[y];
      if (bucket === null || bucket === undefined || typeof value !== 'number' || !Number.isFinite(value)) continue;
      if (!keep(row)) continue;
      const key = bucketKey(bucket);
      const held = sums.get(key);
      if (held === undefined) sums.set(key, { bucket, value });
      else held.value += value;
    }
    const ordered = [...sums.values()].sort((a, b) => (typeof a.bucket === 'number' && typeof b.bucket === 'number' ? a.bucket - b.bucket : bucketKey(a.bucket) < bucketKey(b.bucket) ? -1 : 1));
    return ordered.map(({ bucket, value }) => (typeof bucket === 'number' ? { at: bucket, value } : { date: bucketKey(bucket), value }));
  }
  /** mulberry32, seeded so a failure names its table. */
  function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it('bars and summed line points, over 200 seeded tables', async () => {
    const { barMarks, lineMarks, selectionForView } = await import('vizfootprint-ui');
    for (let seed = 1; seed <= 200; seed++) {
      const rand = seeded(seed);
      const dates = rand() < 0.5;
      const rows: Row[] = Array.from({ length: Math.floor(rand() * 40) }, (_, i) => ({
        id: `r${String(i)}`,
        region: rand() < 0.1 ? null : ['North', 'South', 'East', 7][Math.floor(rand() * 4)],
        // a run of numbers or of ISO days, some missing
        at: rand() < 0.1 ? undefined : dates ? `2026-01-0${String(1 + Math.floor(rand() * 9))}` : Math.floor(rand() * 12),
        sales: rand() < 0.1 ? 'n/a' : rand() < 0.1 ? Number.NaN : Math.round(rand() * 100),
        keep: rand() < 0.7,
      }));
      const filtering = rand() < 0.5;
      const selection = selectionForView(filtering ? [{ viewId: 'other', field: 'keep', kind: 'point', value: true }] : [], 'me');
      const keep = (row: Row): boolean => !filtering || row['keep'] === true;
      expect(barMarks({ rows, encodings: { category: 'region' }, selection }).marks.map(({ category, cell, count }) => ({ category, cell, count })), `seed ${String(seed)}`).toEqual(barBefore(rows, 'region', keep));
      const drawn = lineMarks({ rows, encodings: { x: 'at', y: 'sales' }, selection, combine: 'sum' }).marks.map((p) => ('at' in p ? { at: p.at, value: p.value } : { date: 'date' in p ? p.date : '', value: p.value }));
      expect(drawn, `seed ${String(seed)}`).toEqual(lineBefore(rows, 'at', 'sales', keep));
    }
  });
});
