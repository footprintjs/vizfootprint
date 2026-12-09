/**
 * THE WORDS OF A LEGEND THAT COUNTS: the bar's highlighted-part words, and a
 * colour two groups share said in a sentence.
 */
import { describe, expect, it } from 'vitest';
import type { GroupCount } from './counts.js';
import { countLabel, entryName, entryRoom, entryText, moreName, moreWords, sharedColours } from './words.js';

const none = { state: 'none' } as const;
const known = (part: number, total: number) => ({ state: 'known', part, total }) as const;
const unknown = (total: number) => ({ state: 'unknown', total }) as const;
const group = (name: string, total: number, share: GroupCount['share']): GroupCount => ({ group: name, total, share });
const points = { one: 'point', many: 'points' } as const;

describe('an entry\'s words', () => {
  it.each([
    [none, 12, '12', 'East · 12', 'select East (12 points)', 'East (12 points)'],
    [known(3, 12), 12, '3 of 12', 'East · 3 of 12', 'select East (3 of 12 points highlighted)', 'East (3 of 12 points highlighted)'],
    [known(0, 12), 12, '0 of 12', 'East · 0 of 12', 'select East (0 of 12 points highlighted)', 'East (0 of 12 points highlighted)'],
    [known(12, 12), 12, '12 of 12', 'East · 12 of 12', 'select East (12 of 12 points highlighted)', 'East (12 of 12 points highlighted)'],
    [unknown(12), 12, '? of 12', 'East · ? of 12', 'select East (12 points, highlighted part not known)', 'East (12 points, highlighted part not known)'],
  ] as const)('%j of %s', (share, total, label, text, pressName, listName) => {
    expect(countLabel(share, total)).toBe(label);
    expect(entryText('East', share, total)).toBe(text);
    expect(entryName(group('East', total, share), points, true)).toBe(pressName);
    expect(entryName(group('East', total, share), points, false)).toBe(listName);
  });

  it('a member of the view\'s own exclude-set says so, as a bar does', () => {
    expect(entryName(group('East', 4, none), points, true, true)).toBe('select East (4 points) — excluded');
  });

  it('is laid out by its longest count, so a selection arriving moves nothing', () => {
    expect(entryRoom('East', 12)).toBe('East · 12 of 12');
    expect(entryRoom('East', 12).length).toBeGreaterThanOrEqual(entryText('East', known(3, 12), 12).length);
  });

  it('the last entry says how many groups it stands for, and their rows', () => {
    expect(moreName({ names: ['a', 'b'], total: 9, share: none })).toBe('and 2 more');
    expect(moreWords({ names: ['a', 'b'], total: 9, share: none }, points)).toBe('and 2 more groups (9 points)');
    expect(moreWords({ names: ['a'], total: 1, share: known(1, 1) }, points)).toBe('and 1 more group (1 of 1 point highlighted)');
  });

  it.each([
    [none, 1, 'East (1 point)'],
    [known(0, 1), 1, 'East (0 of 1 point highlighted)'],
    [known(1, 1), 1, 'East (1 of 1 point highlighted)'],
    [unknown(1), 1, 'East (1 point, highlighted part not known)'],
    [none, 0, 'East (0 points)'],
    [none, 2, 'East (2 points)'],
  ] as const)('one point is said in the singular: %j of %s', (share, total, said) => {
    expect(entryName(group('East', total, share), points, false)).toBe(said);
  });
});

describe('a colour two groups share is said, not hidden', () => {
  const ink = (map: Record<string, string>) => (g: string) => map[g]!;
  it.each([
    ['every group its own colour', ['a', 'b', 'c'], { a: '1', b: '2', c: '3' }, 3, []],
    ['one colour for all', ['a', 'b', 'c'], { a: '1', b: '1', c: '1' }, 3, ['all 3 groups share one colour']],
    ['two share', ['a', 'b', 'c'], { a: '1', b: '2', c: '1' }, 3, ['a and c share one colour']],
    ['three share', ['a', 'b', 'c', 'd'], { a: '1', b: '1', c: '2', d: '1' }, 4, ['a, b and d share one colour']],
    ['two pairs', ['a', 'b', 'c', 'd'], { a: '1', b: '2', c: '1', d: '2' }, 4, ['a and c share one colour', 'b and d share one colour']],
    ['one shown and one cut', ['a', 'b', 'c'], { a: '1', b: '2', c: '1' }, 2, ['a and 1 more share one colour']],
    ['both cut: the first of them is named', ['a', 'b', 'c'], { a: '2', b: '1', c: '1' }, 1, ['b and 1 more share one colour']],
    ['two colours, each cut whole, read as two sentences', ['a', 'b', 'c', 'd', 'e'], { a: '#1', b: '#2', c: '#2', d: '#3', e: '#3' }, 1, ['b and 1 more share one colour', 'd and 1 more share one colour']],
  ] as const)('%s', (_, groups, map, shown, said) => {
    expect(sharedColours(groups, ink(map), shown)).toEqual(said);
  });

  it('no two colours ever read as one sentence, over generated groups, colours and bounds', () => {
    let seed = 7;
    const next = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let run = 0; run < 400; run++) {
      const groups = Array.from({ length: 1 + next(12) }, (_, i) => `g${String(i)}`);
      const colours = 1 + next(5);
      const map = Object.fromEntries(groups.map((g) => [g, `#${String(next(colours))}`]));
      const said = sharedColours(groups, ink(map), next(groups.length + 1));
      expect(new Set(said).size).toBe(said.length);
    }
  });
});
