/** WHAT THE GUIDE SHOWS (`./README.md`): its program runs and checks its own answers, and its table names every part that a kind may have. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import type { CalculationKind } from './index.js';

type Parts = CalculationKind extends infer K ? (K extends unknown ? keyof K : never) : never;
const PARTS: { readonly [P in Parts]: true } = {
  builtin: true, lands: true, takes: true, reads: true, names: true, make: true, columns: true, cuts: true,
  ownTable: true, settled: true, keepsAbsence: true, tooLarge: true, madeOf: true,
};

it('the program writes a kind, saves a session and opens it again', async () => {
  const printed = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  try {
    await import(/* @vite-ignore */ fileURLToPath(new URL('../../../../examples/own-calculation.mjs', import.meta.url)));
    expect(printed.mock.calls).toEqual([['added column calm, the mean of cups over 2 days']]);
  } finally {
    printed.mockRestore();
  }
});

it('the table has every part of a kind', () => {
  const guide = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  const table = guide.slice(guide.indexOf('## What a kind is'), guide.indexOf('## Where to hand it in'));
  const named = [...table.matchAll(/^\| ((?:`\w+`(?:, )?)+) \|/gm)].flatMap(([, cell]) => cell!.replaceAll('`', '').split(', '));
  expect(named.sort()).toEqual(Object.keys(PARTS).sort());
});
