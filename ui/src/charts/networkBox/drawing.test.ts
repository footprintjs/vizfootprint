import { describe, expect, it } from 'vitest';
import { makeRng } from '../../../../src/fdr/rng.js';
import { cellName } from '../../binding/network/words.js';
import { columnsOf } from '../../primitives/scales.js';
import { boxDrawing, type BoxDrawing } from './drawing.js';
import { BOX, LETTER, boxSize, type BoxSize } from './size.js';
import { boxTexts, type BoxTexts } from './texts.js';

const ALL = { subtitle: 'what', status: 'state', tone: 'health' };
const size = boxSize(ALL);
const draw = (texts: BoxTexts, at: BoxSize = size) => boxDrawing(texts, at);

describe('where the parts of a box stand', () => {
  it('writes the name, two lines, and a status after its sign', () => {
    const drawn = draw({ name: 'Flour mill', subtitle: 'grinds rye and wheat in the old mill', status: 'on time', tone: 'good' });
    expect(drawn.name).toEqual({ text: 'Flour mill', x: 12, y: size.rows.name });
    expect(drawn.subtitle).toEqual([{ text: 'grinds rye and wheat in', x: 12, y: size.rows.subtitle![0] }, { text: 'the old mill', x: 12, y: size.rows.subtitle![1] }]);
    expect(drawn.sign).toEqual({ tone: 'good', x: 17.5, y: size.rows.status! - 3.5 });
    expect(drawn.status).toEqual({ text: 'on time', x: 28, y: size.rows.status });
    expect(drawn).not.toHaveProperty('badge');
  });

  it('starts a neutral status where the other lines start, with no sign', () => {
    const drawn = draw({ name: 'Oven', status: 'open' });
    expect(drawn.status!.x).toBe(12);
    expect(drawn).not.toHaveProperty('sign');
  });

  it('draws only the rows its size was made for', () => {
    const drawn = draw({ name: 'Oven', subtitle: 'stone', status: 'open', tone: 'good' }, boxSize({}));
    expect(drawn).toEqual({ name: { text: 'Oven', x: 12, y: expect.any(Number) }, subtitle: [] });
  });

  it('puts the badge at the top right and gives the name the rest', () => {
    const name = 'Sourdough starter in the cellar';
    const plain = draw({ name }), badged = draw({ name, badge: 'new' });
    expect(plain.name.text).toBe('Sourdough starter i…');
    expect(badged.badge!.pill).toEqual({ x: 128, y: expect.closeTo(11), width: 28, height: 14 });
    expect(badged.badge).toMatchObject({ text: 'new', x: 133 });
    expect(badged.name.text).toBe('Sourdough star…');
    expect(draw({ name, badge: '3' }).badge!.pill.width).toBe(16);
  });

  it('never draws a badge narrower than it is high', () => {
    const { pill, x } = draw({ name: 'Oven', badge: '3' }, boxSize(ALL)).badge!;
    expect(pill.width).toBeGreaterThanOrEqual(pill.height);
    expect(x - pill.x).toBeCloseTo((pill.width - 6) / 2);
  });

  it('gives a long badge half of the room and no more', () => {
    const { badge, name } = draw({ name: 'Sourdough starter', badge: 'waiting for flour' });
    expect(badge!.text).toBe('waiting f…');
    expect(name.text).toBe('Sourdoug…');
  });

  it('draws a number whole or not at all', () => {
    const narrow = boxSize(ALL, { width: 90 });
    const least = boxSize(ALL, { width: 80 });
    const subtitle = (text: string, at: BoxSize) => draw({ name: 'Oven', subtitle: text }, at).subtitle.map((line) => line.text);
    expect(subtitle('1,234,567,890,123,456', boxSize(ALL, { width: 168, textScale: 2 }))).toEqual(['…']);
    expect(subtitle('1,234,567,890 loaves of rye bread', least)).toEqual(['…']);
    expect(subtitle('loaves 1 234 567 of rye', narrow)).toEqual(['loaves', '1\u00A0234\u00A0567 …']); // it goes to the next line whole
    expect(subtitle('loaves:1,234,567', least)).toEqual(['loaves:', '1,234,567']);
    expect(draw({ name: 'Oven', badge: '1,234,567' }, narrow).badge!.text).toBe('…');
    expect(draw({ name: 'Oven', badge: '12' }, narrow).badge!.text).toBe('12');
    expect(draw({ name: 'Oven', status: 'about -1,234,567' }, narrow).status!.text).toBe('about …');
    expect(draw({ name: 'Oven', subtitle: 'one of about 1,234,567,890 loaves' }, narrow).subtitle.map(({ text }) => text)).toEqual(['one of', 'about …']);
    expect(subtitle('2019 25000', least)).toEqual(['2019', '25000']); // five digits after a space are a number of their own
    expect(draw({ name: 'Oven', badge: '１，２３４，５６７' }).badge!.text).toBe('…');
    expect(draw({ name: 'Oven', badge: '10⁻⁵ grams' }, least).badge!.text).toBe('…');
    expect(subtitle('we baked quite a lot 12… loaves of rye and some other bread today', size)[0]).toBe('we baked quite a lot 12…'); // what the cell itself says is not a cut
  });

  it('starts no line with a minus that is none, and leaves none behind that is one', () => {
    const lines = (text: string) => draw({ name: 'Oven', subtitle: text }, boxSize(ALL, { width: 80 })).subtitle.map((line) => line.text);
    expect(lines('1,000-2,000 loaves')).toEqual(['1,000-', '2,000 lo…']);
    expect(lines('1,000–2,000')).toEqual(['1,000–', '2,000']);
    expect(lines('2026-03-01T06')).toEqual(['2026-03-', '01T06']);
    expect(lines('ab –1,234,567')).toEqual(['ab', '…']);
    expect(lines('loaves –1,234')).toEqual(['loaves', '–1,234']);
    expect(lines('loaves,–1,234')).toEqual(['loaves,', '–1,234']);
  });

  it('keeps the direction of each line to itself, the dots of a cut included', () => {
    const { name } = draw({ name: 'مخبز الحي القديم للخبز والمعجنات' });
    expect(name.text.startsWith('\u2068')).toBe(true);
    expect(name.text.endsWith('…\u2069')).toBe(true);
  });
});

/** Every rectangle the drawing covers, with room for a tall letter above a line and a tail below it. */
function inked({ name, subtitle, status, sign, badge }: BoxDrawing, k: number) {
  const words = (part: string, { text, x, y }: { text: string; x: number; y: number }, font: number) =>
    ({ part, left: x, right: x + columnsOf(text) * LETTER * font * k, top: y - 0.85 * font * k, bottom: y + 0.25 * font * k });
  const { small } = BOX;
  return [
    words('name', name, BOX.name.font),
    ...subtitle.map((line, i) => words(`subtitle ${i}`, line, small.font)),
    ...(status ? [words('status', status, small.font)] : []),
    ...(sign ? [{ part: 'sign', left: sign.x - 5.5 * k, right: sign.x + 5.5 * k, top: sign.y - 5.5 * k, bottom: sign.y + 5.5 * k }] : []),
    ...(badge ? [{ part: 'badge', left: badge.pill.x, right: badge.pill.x + badge.pill.width, top: badge.pill.y, bottom: badge.pill.y + badge.pill.height }] : []),
  ];
}

it('for every row, mix of channels, width and text scale: all is inside the box, nothing covers anything else, and no text is lost without dots', () => {
  const rng = makeRng(20261222);
  const whole = (below: number) => Math.floor(rng.next() * below);
  const pick = <T,>(from: readonly T[]): T => from[whole(from.length)]!;
  const WORDS = ['flour', 'mill', 'a', 'sourdoughstarter', 'Donaudampfschifffahrtsgesellschaft', '世界パン工場', 'مخبز', '👩\u200D🍳👩\u200D🍳👩\u200D🍳', '1,234,567', '-8.5', 'e\u0301', '\n'];
  const text = () => Array.from({ length: 1 + whole(8) }, () => pick(WORDS)).join(pick([' ', '-', '']));
  const cell = () => pick([undefined, null, '', 0, 7, 1234567.25, -12, true, new Date('2026-03-01'), text(), text(), text()]);
  let cuts = 0;
  for (let run = 0; run < 3000; run += 1) {
    const bound = { subtitle: pick([undefined, 'what']), status: pick([undefined, 'state']), tone: pick([undefined, 'health']) };
    const textScale = pick([0.8, 1, 1.25, 2]);
    const at = boxSize(bound, { textScale, width: pick([undefined, 80, 100, 168, 333.3]) });
    const texts = boxTexts({
      name: cellName(cell()), badge: cell(),
      ...(bound.subtitle && { subtitle: cell() }), ...(bound.status && { status: cell() }), ...(bound.tone && { tone: pick(['good', 'warning', 'bad', 'other', null]) }),
    });
    const drawn = draw(texts, at);
    const said = JSON.stringify({ at, texts, drawn });
    const parts = inked(drawn, textScale);
    for (const part of parts) {
      const message = `${part.part} of ${said}`;
      expect(part.left, message).toBeGreaterThanOrEqual(BOX.padX * textScale - 1e-6);
      expect(part.right, message).toBeLessThanOrEqual(at.width - BOX.padX * textScale + 1e-6);
      expect(part.top, message).toBeGreaterThanOrEqual(0);
      expect(part.bottom, message).toBeLessThanOrEqual(at.height);
      for (const other of parts) {
        if (other === part) continue;
        const apart = other.left >= part.right || part.left >= other.right || other.top >= part.bottom || part.top >= other.bottom;
        expect(apart, `${other.part} over ${message}`).toBe(true);
      }
    }
    // every run of digits in small letters is one of the cell, whole
    const numbers = (written: string) => written.match(/\d[\d.,]*/g) ?? [];
    for (const [wanted = '', lines] of [[texts.subtitle, drawn.subtitle], [texts.status, [drawn.status]], [texts.badge, [drawn.badge]]] as const) {
      const whole = numbers(wanted);
      for (const line of lines) for (const number of numbers(line?.text ?? '')) expect(whole, said).toContain(number);
    }
    // every text of the row is there: whole, or with dots at its end
    const ink = (word: string) => word.replace(/[\s\u2066-\u2069]/g, '');
    const shown: [string | undefined, string][] = [[texts.name, drawn.name.text], [texts.subtitle, drawn.subtitle.map((line) => line.text).join('')], [texts.status, drawn.status?.text ?? ''], [texts.badge, drawn.badge?.text ?? '']];
    for (const [wanted = '', written] of shown) {
      if (ink(written) === ink(wanted)) continue;
      cuts += 1;
      expect(ink(written).endsWith('…'), said).toBe(true);
      expect(ink(wanted).startsWith(ink(written).slice(0, -1)), said).toBe(true);
    }
  }
  expect(cuts).toBeGreaterThan(1000);
});

it('for every way to write a number, at every room: no line ends inside one, and none is left out while a line can hold it', () => {
  const rng = makeRng(20261223);
  const whole = (below: number) => Math.floor(rng.next() * below);
  const pick = <T,>(from: readonly T[]): T => from[whole(from.length)]!;
  const NUMBERS = [
    '7', '12', '2019', '1,234,567', '1.234.567,89', '1,234,567,890,123,456', '1.234567e25', '-1.5e-7', '+3E+25', '−42', '.5', '-.25', '1 234 567 890', '12 345 678', '1\u00A0234\u00A0567',
    '1\u202F234\u202F567,5', '1’234’567’890', "1'234'567", '١٬٢٣٤٬٥٦٧٬٨٩٠', '١٢٫٥', '१२३४५६७', '１２３４５６', '-\u200E1,234,567', '12\u200F,345\u200E,678', '10²⁵', '1½', '１，２３４，５６７', '１．５', '10⁻⁵', '2⁺³', '–42', '⁻⁵',
  ];
  const WORDS = ['loaves', 'of rye', 'a', 'flour-', 'about (', 'kg', '\u2068', '\u2069', '世界', 'مخبز', '…', '%', ': '];
  /** What takes ink: a break or a mark for direction does not say where a line ends. */
  const ink = (text: string) => text.replace(/[\s\u061C\u200E\u200F\u2066-\u2069]/g, '');
  let leftOut = 0, movedOn = 0;
  for (let run = 0; run < 6000; run += 1) {
    let cell = '';
    const spans: { from: number; to: number; columns: number }[] = [];
    for (let i = 1 + whole(3); i > 0; i -= 1) {
      cell += Array.from({ length: whole(4) }, () => pick(WORDS)).join(pick([' ', '']));
      const number = pick(NUMBERS);
      cell += pick([' ', '', '\u2068']);
      spans.push({ from: ink(cell).length, to: ink(cell + number).length, columns: columnsOf(number) });
      cell += `${number}${pick([' ', '\u2069'])}${pick(['loaves', 'kg'])} `; // a word between two numbers, so that they stay two
    }
    const width = pick([80, 90, 120, 168, 240]), textScale = pick([0.8, 1, 1.25, 2]);
    const at = boxSize(ALL, { width, textScale });
    const drawn = draw({ name: 'Oven', subtitle: cell, status: cell, badge: cell }, at);
    for (const lines of [drawn.subtitle, [drawn.status!], [drawn.badge!]]) {
      const written = lines.map(({ text }) => ink(text));
      const cut = written.join('') !== ink(cell);
      const said = JSON.stringify({ cell, width, textScale, written });
      if (cut) {
        expect(written.at(-1)!.endsWith('…'), said).toBe(true);
        written[written.length - 1] = written.at(-1)!.slice(0, -1);
      }
      expect(ink(cell).startsWith(written.join('')), said).toBe(true);
      let end = 0;
      for (const line of written) {
        end += line.length;
        for (const { from, to } of spans) expect(end <= from || end >= to, `${end} in ${from} to ${to} of ${said}`).toBe(true);
      }
      const next = cut && spans.find(({ from }) => from === end);
      if (next) leftOut += 1;
      if (lines === drawn.subtitle && lines.length === 2 && spans.some(({ from }) => from === written[0]!.length)) movedOn += 1;
      const most = Math.floor((at.width - 2 * BOX.padX * textScale) / (BOX.small.font * LETTER * textScale) + 1e-9);
      if (next && lines === drawn.subtitle && lines.length === 1) expect(next.columns, said).toBeGreaterThan(Math.max(3, most));
    }
  }
  expect(leftOut).toBeGreaterThan(1000);
  expect(movedOn).toBeGreaterThan(500);
});
