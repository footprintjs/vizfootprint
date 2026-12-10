// @vitest-environment jsdom
/**
 * WHAT A NOTE OF 20 STEP PHRASES COSTS over a made-up 100,000-row table. Twenty commits each
 * select one of twenty groups (100 rows each); one note cites all twenty. The clock runs around:
 *   - the round of reads: the note mounted, each phrase asking its step's rows once (`rowsAt`),
 *     until every answer is in;
 *   - pointer moves: 1,000 enters and leaves across the twenty phrases, answered from what was read.
 * It counts the session reads in each, so the law "read per cited moment, not per pointer move" is a
 * number beside the time. The first round on a fresh session is reported alone, then five samples; the
 * median is the figure. jsdom, not a
 * browser: this compares one commit with another on one machine.
 *
 *   npm run bench:step-rows      (from the repository root: writes bench/step-rows/last-run.json and prints it)
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { buildDashboard } from '../../src/def/index.js';
import type { InteractionSession } from '../../src/session/index.js';
import { polyfillPointerEvent } from '../../ui/src/contract/pointerEvent.coverage.helpers.js';
import { ProseText } from '../../ui/src/panels/ProseText.js';
import type { ProseRefView } from '../../ui/src/adapter/types.js';
import { createDashboardHover, usePhraseLinking, type DashboardHover, type SavedRowsSource } from '../../ui/src/linkedPhrases/index.js';

polyfillPointerEvent();

const N = 100_000;
const STEPS = 20;
const SAMPLES = 5;
const MOVES = 1_000;
const rows = Array.from({ length: N }, (_, i) => ({ id: `r${String(i)}`, group: `g${String(i % 1000)}`, value: i % 97 }));

async function session(): Promise<{ s: InteractionSession; commits: string[] }> {
  const s = buildDashboard({ data: { t: { rows, key: 'id' } }, actors: { groups: { actor: 'user' } }, defaultTable: 't' }).createSession();
  const commits: string[] = [];
  for (let i = 0; i < STEPS; i++) {
    const r = await s.dispatch({ verb: 'select', viewId: 'groups', field: 'group', value: `g${String(i)}`, cause: { requestedBy: 'user', computedBy: 'user' } });
    if (!r.ok || r.commit === undefined) throw new Error('refused');
    commits.push(r.commit.id);
  }
  return { s, commits };
}

function Note({ hover, source, text, refs }: { readonly hover: DashboardHover; readonly source: SavedRowsSource; readonly text: string; readonly refs: readonly ProseRefView[] }): JSX.Element {
  const linking = usePhraseLinking(hover, source, [], 'one');
  return <ProseText text={text} refs={refs} linking={linking} onSeek={() => undefined} />;
}

async function once(s: InteractionSession, commits: readonly string[]): Promise<{ readMs: number; reads: number; moveMs: number; movesRead: number }> {
  let reads = 0;
  const source: SavedRowsSource = { savedRows: (id) => s.savedRows(id), rowsAt: (id) => (reads++, s.rowsAt(id)) };
  const words = commits.map((_, i) => `step ${String(i)}`);
  const text = words.join(', ');
  const refs: ProseRefView[] = commits.map((commit, i) => {
    const start = text.indexOf(words[i]!);
    return { span: [start, start + words[i]!.length], commit };
  });
  const hover = createDashboardHover();
  const t0 = performance.now();
  const view = render(<Note hover={hover} source={source} text={text} refs={refs} />);
  const phrases = [...view.container.querySelectorAll<HTMLElement>('.vzf-phrase')];
  await waitFor(() => {
    fireEvent.pointerEnter(phrases[STEPS - 1]!);
    expect(hover.get()?.ids.length).toBe(100);
  });
  const readMs = performance.now() - t0;
  const readsAfterRound = reads;
  const t1 = performance.now();
  await act(async () => {
    for (let m = 0; m < MOVES; m++) {
      const p = phrases[m % STEPS]!;
      fireEvent.pointerEnter(p);
      fireEvent.pointerLeave(p);
    }
  });
  const moveMs = performance.now() - t1;
  cleanup();
  return { readMs, reads: readsAfterRound, moveMs, movesRead: reads - readsAfterRound };
}

const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

it('a note of 20 step phrases over 100,000 rows', async () => {
  const { s, commits } = await session();
  const cold = await once(s, commits); // the first round on a fresh session, then the warm samples
  const samples = [];
  for (let i = 0; i < SAMPLES; i++) samples.push(await once(s, commits));
  const result = {
    rows: N,
    stepPhrases: STEPS,
    rowsPerStep: 100,
    samples: SAMPLES,
    firstRoundMs: Number(cold.readMs.toFixed(1)),
    readRoundMedianMs: Number(median(samples.map((x) => x.readMs)).toFixed(1)),
    sessionReadsPerRound: samples.map((x) => x.reads),
    pointerMoves: MOVES,
    pointerMovesMedianMs: Number(median(samples.map((x) => x.moveMs)).toFixed(1)),
    sessionReadsDuringMoves: samples.map((x) => x.movesRead),
    node: process.version,
  };
  writeFileSync(path.resolve('bench/step-rows/last-run.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
  expect(result.sessionReadsPerRound.every((n) => n === STEPS)).toBe(true);
  expect(result.sessionReadsDuringMoves.every((n) => n === 0)).toBe(true);
});
