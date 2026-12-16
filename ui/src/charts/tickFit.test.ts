import { describe, it, expect } from 'vitest';
import { MIN_PLOT, fitTick, fitsBand, namesEvery, namesMargin, namesTicks, slantsLabels, TICK_ANGLE, TICK_CHAR_PX, type NamesRow } from './tickFit.js';
import { bandCentre } from '../primitives/scales.js';

/** A row far from the left edge, so only the room beneath the axis bounds the slant: 56px of it holds ~87px, 14 characters. */
const row = (chars: number, over: Partial<NamesRow> = {}): NamesRow => ({ band: chars * TICK_CHAR_PX, from: 1000, room: 56, ...over });
const LONG = 'Carbapenemase-producing Enterobacterales';

describe('tickFit — which way a row of names is written', () => {
  it('names that all fit their bands stay level and whole', () => {
    expect(slantsLabels(['Party', 'Work'], row(5))).toBe(false);
    expect(slantsLabels([], row(0))).toBe(false);
    expect(fitsBand('Party', 5 * TICK_CHAR_PX)).toBe(true);
    expect(fitTick('Party', false, row(5), 0)).toEqual({ rotate: false, text: 'Party', clipped: false });
  });

  it('one name wider than its band slants the whole row, the short ones too', () => {
    expect(slantsLabels(['Party', 'Formal'], row(5))).toBe(true);
    expect(fitTick('Party', true, row(5), 0)).toEqual({ rotate: true, text: 'Party', clipped: false });
  });

  it('a row over wide bands stays level: the slant would hold less of a name than its band does', () => {
    // 14 characters on the slant: a band of 15 loses one by it, a band of 13 gains one
    expect(slantsLabels([LONG], row(15))).toBe(false);
    expect(slantsLabels([LONG], row(13))).toBe(true);
    // beneath a short chart there is hardly a slant at all
    expect(slantsLabels([LONG], row(8, { room: 16 }))).toBe(false);
  });

  it('what counts is the letters of the whole row: a level name is cut one character short of its band', () => {
    // a band of 88px is wider than the 87px the slant holds, and still shows one letter less
    const at: NamesRow = { band: 88, from: 1000, room: 56 };
    expect([false, true].map((slanted) => fitTick(LONG, slanted, at, 0)?.text)).toEqual(['Carbapenemas…', 'Carbapenemase…']);
    expect(slantsLabels([LONG], at)).toBe(true);
    // the first tick has 49px to its left, 10 characters along the slant: it loses 3 letters, each later name gains 1
    const edge: NamesRow = { ...at, from: 5 };
    expect(slantsLabels([LONG, LONG, LONG, LONG], edge)).toBe(false);
    expect(slantsLabels([LONG, LONG, LONG, LONG, LONG], edge)).toBe(true);
  });

  it('no name pays for a long neighbour: a row that would cut one its band holds stays level', () => {
    // the first tick has 30px to its left, so ~39px along the slant (6 characters), and its band holds 7
    const edge = row(7, { from: 9 });
    expect(slantsLabels(['Phoenix', LONG], edge)).toBe(false);
    // a name that is whole either way does not hold the row back
    expect(slantsLabels(['Mesa', LONG], edge)).toBe(true);
  });

  it('a row over bands too narrow for a cut name turns, and writes every second or third of its names', () => {
    const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);
    // under a framed chart a slant has 8px and shows one letter, as a level name does
    const crowded: NamesRow = { band: 9.6, from: 60, room: 8 };
    expect(slantsLabels(hours, crowded)).toBe(true);
    expect(slantsLabels(hours, { ...crowded, band: 12 })).toBe(false);
    expect(fitTick('07:00', false, { ...crowded, band: 12 }, 7)?.text).toBe('0…'); // 12px of name in 12px
    expect(slantsLabels(['1', '2', '3'], crowded)).toBe(false); // whole names, which need no turn
    const written = (band: number): (string | undefined)[] => hours.slice(0, 7).map((hour, i) => fitTick(hour, true, { band, from: 60, room: 56 }, i)?.text);
    expect(written(12)).toEqual(hours.slice(0, 7));
    expect(written(9.6)).toEqual(['00:00', undefined, '02:00', undefined, '04:00', undefined, '06:00']);
    expect(written(5)).toEqual(['00:00', undefined, undefined, '03:00', undefined, undefined, '06:00']);
    // no room at all writes the first name alone; a level row leaves none out
    expect(written(0)).toEqual(['00:00', ...Array<undefined>(6).fill(undefined)]);
    expect(['1', '2', '3'].map((name, i) => fitTick(name, false, crowded, i)?.text)).toEqual(['1', '2', '3']);
  });

  it('over every row: a name its band holds is drawn whole, the row is written the way that shows more letters of it, no level name leaves its band, and no slanted one runs through the next', () => {
    let turned = 0;
    let level = 0;
    // a fixed pseudo-random walk: the same rows on every machine
    let seed = 7;
    const next = (below: number): number => (seed = (seed * 48271) % 2147483647) % below;
    for (let n = 0; n < 3000; n += 1) {
      const names = Array.from({ length: 1 + next(8) }, (_unused, i) => `${String(i)}${'x'.repeat(next(30))}`);
      const at: NamesRow = { band: 5 + next(n % 3 === 0 ? 15 : 160), from: next(60), room: next(60) };
      const slanted = slantsLabels(names, at);
      const fits = names.map((name, i) => fitTick(name, slanted, at, i));
      const every = namesEvery(slanted, at);
      expect(fits.map((fit) => fit !== undefined)).toEqual(names.map((_unused, i) => i % every === 0));
      // the tallest letter of a tick is 7.63px high (a real browser's measure): two written lines stand that far apart, and one name fewer between them would not
      const apart = (names_: number): number => names_ * at.band * Math.sin((TICK_ANGLE * Math.PI) / 180);
      if (slanted) expect(apart(every) >= 7.63 && (every === 1 || apart(every - 1) < 7.63), JSON.stringify(at)).toBe(true);
      for (const [i, name] of names.entries()) if (i % every === 0 && fitsBand(name, at.band)) expect(fits[i]!.text, `${name} in ${JSON.stringify(at)}`).toBe(name);
      expect(fits.every((fit) => fit === undefined || fit.rotate === slanted)).toBe(true);
      const letters = (way: boolean): number => names.reduce((sum, name, i) => sum + (fitTick(name, way, at, i)?.text ?? '').replace('…', '').length, 0);
      const pays = names.some((name, i) => fitsBand(name, at.band) && fitTick(name, true, at, i)?.clipped === true);
      const crowded = at.band < 2 * TICK_CHAR_PX && names.some((name) => !fitsBand(name, at.band));
      expect(slanted, `${names.join()} in ${JSON.stringify(at)}`).toBe(!pays && (crowded || letters(true) > letters(false)));
      if (!slanted) expect(fits.every((fit) => fitsBand(fit!.text, at.band)), `${names.join()} in ${JSON.stringify(at)}`).toBe(true);
      if (slanted) turned += 1;
      else level += 1;
    }
    expect(Math.min(turned, level)).toBeGreaterThan(300);
  });
});

describe('tickFit — one name', () => {
  it('a slanted name is whole when the room holds it, and cut with an ellipsis when it does not', () => {
    expect(fitTick('Salmonellosi', true, row(5), 0)).toEqual({ rotate: true, text: 'Salmonellosi', clipped: false });
    expect(fitTick(LONG, true, row(5), 0)).toEqual({ rotate: true, text: 'Carbapenemase…', clipped: true });
  });

  it('no room at all still leaves one character', () => {
    expect(fitTick('Pertussis', true, row(5, { room: 0 }), 0)?.text).toBe('P…');
    expect(fitTick('Pertussis', false, row(0), 0)?.text).toBe('P…');
  });

  it('the left edge bounds the slant too: the first name is cut harder than one with room to its left', () => {
    const edge = row(5, { from: 5 }); // 20px to the left edge → ~26px along the slant → 4 characters
    expect([0, 1, 2, 3].map((i) => fitTick(LONG, true, edge, i)?.text)).toEqual(['Car…', 'Carbapene…', 'Carbapenemase…', 'Carbapenemase…']);
  });

  it('a level name is cut to its band, one character short of it, so two cut neighbours do not run together', () => {
    expect(fitTick('North region direct', false, row(13), 0)).toEqual({ rotate: false, text: 'North regio…', clipped: true });
  });

  it('fitsBand measures values at their own character width', () => {
    expect(fitsBand('88344', 30)).toBe(true); // 5 × 6 = 30 at tick size
    expect(fitsBand('88344', 30, 6.6)).toBe(false); // 33 at value size
  });
});

describe('tickFit — the margin a row takes and the ticks in it', () => {
  const box = { band: 30, from: 40, pad: 48, height: 300, top: 20 };

  it('a level row keeps the chart’s own margin, a slanted one takes 40px more', () => {
    expect(namesMargin(['East', 'West'], box)).toMatchObject({ bottom: 48, slanted: false });
    expect(namesMargin(['East coast', 'West'], box)).toEqual({ bottom: 88, slanted: true, row: { band: 30, from: 40, room: 88 - 12 - 24 } });
    expect(namesMargin([], box).bottom).toBe(48);
  });

  it('a short chart gives what its plot can spare, and turns no row that would hold less than its bands', () => {
    // 126px high: 66px of margin leave the plot its 40px, 30px of them under the axis (~46px along the slant)
    expect(namesMargin(['East coast'], { ...box, height: 20 + MIN_PLOT + 66 })).toMatchObject({ bottom: 66, slanted: true });
    expect(namesMargin(['East coast'], { ...box, height: 100 })).toMatchObject({ bottom: 48, slanted: false });
  });

  it('a tick stands at the centre of its band and keeps the whole name where it is cut', () => {
    const at = row(8, { from: 0, room: 16 });
    expect(namesTicks(['East', LONG], false, at)).toEqual([
      { position: bandCentre(0, at.band, 0), label: 'East' },
      { position: bandCentre(0, at.band, 1), label: 'Carbap…', title: LONG },
    ]);
    expect(namesTicks([LONG], true, row(8))).toEqual([{ position: 1000 + at.band / 2, label: 'Carbapenemase…', slanted: true, title: LONG }]);
  });
});
