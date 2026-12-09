/**
 * DELIMITED TEXT BY POSITION — `readCSVRecords`, the one tokenizer.
 *
 * `parseCSV` keys every record by header name, so a header written twice kept
 * one column, a cell past the header's width had no name to go under, a short
 * row read like empty cells, and a quote that never closed swallowed the rest
 * of the file with nothing said. The reader hands back what the text says
 * first: each record's cells in order, how many it carried, the line it starts
 * on, and the quote still open at the end. The table below is the case list;
 * the generated test at the end holds `parseCSV` to its old output.
 */
import { describe, expect, it } from 'vitest';
import { parseCSV, parseCSVTyped, readCSVRecords, type CSVRecords } from './csv.js';

/** The case table: text in, records (cells and starting line) and the open quote out. */
const CASES: ReadonlyArray<{ readonly name: string; readonly text: string; readonly delimiter?: string; readonly want: CSVRecords }> = [
  { name: 'empty text has no records', text: '', want: { records: [] } },
  {
    name: 'a header and rows, one line each',
    text: 'a,b\n1,2\n3,4\n',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['1', '2'], line: 2 }, { cells: ['3', '4'], line: 3 }] },
  },
  {
    name: 'a header written twice keeps both cells',
    text: 'id,score,score\nx,1,2\n',
    want: { records: [{ cells: ['id', 'score', 'score'], line: 1 }, { cells: ['x', '1', '2'], line: 2 }] },
  },
  {
    name: 'a long row keeps every cell past the header, behind an empty one too',
    text: 'a,b\n1,2,,4\n',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['1', '2', '', '4'], line: 2 }] },
  },
  {
    name: 'a short row is short; empty cells are cells',
    text: 'a,b,c\n9\n,,\n',
    want: { records: [{ cells: ['a', 'b', 'c'], line: 1 }, { cells: ['9'], line: 2 }, { cells: ['', '', ''], line: 3 }] },
  },
  {
    name: 'a line break inside quotes stays in the cell and moves the next line on',
    text: 'name,note\n"multi\nline",x\ny,z\n',
    want: { records: [{ cells: ['name', 'note'], line: 1 }, { cells: ['multi\nline', 'x'], line: 2 }, { cells: ['y', 'z'], line: 4 }] },
  },
  {
    name: 'CRLF inside quotes counts as one line',
    text: 'a\r\n"p\r\nq"\r\nr\r\n',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: ['p\r\nq'], line: 2 }, { cells: ['r'], line: 4 }] },
  },
  {
    name: 'a lone CR inside quotes counts as one line',
    text: 'a\r"p\rq"\rr',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: ['p\rq'], line: 2 }, { cells: ['r'], line: 4 }] },
  },
  {
    name: 'an empty line in the middle is a record of one empty cell',
    text: 'a\n1\n\n2\n',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: ['1'], line: 2 }, { cells: [''], line: 3 }, { cells: ['2'], line: 4 }] },
  },
  {
    name: 'a last line holding only "" is a record of one empty cell, with no line end after it',
    text: 'a\n""',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: [''], line: 2 }] },
  },
  {
    name: 'a last line holding only "" is a record of one empty cell, with a line end after it',
    text: 'a\n""\n',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: [''], line: 2 }] },
  },
  {
    name: 'h, x, "" — three records, with or without the last line end',
    text: 'h\nx\n""',
    want: { records: [{ cells: ['h'], line: 1 }, { cells: ['x'], line: 2 }, { cells: [''], line: 3 }] },
  },
  {
    name: 'a last line holding a delimiter is a record',
    text: 'a,b\n,',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['', ''], line: 2 }] },
  },
  {
    name: 'a leading byte-order mark is not a cell and not a line',
    text: '﻿a,b\n1,2',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['1', '2'], line: 2 }] },
  },
  {
    name: 'doubled quotes inside quotes are one quote',
    text: 'q\n"she said ""hi"""\n',
    want: { records: [{ cells: ['q'], line: 1 }, { cells: ['she said "hi"'], line: 2 }] },
  },
  {
    name: 'a custom delimiter',
    text: 'a;b\n1;2\n',
    delimiter: ';',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['1', '2'], line: 2 }] },
  },
  {
    name: 'a quote that never closes: the line it opened on, and every line after it swallowed',
    text: 'a,b\n1,"open\n3,4\n5,6',
    want: { records: [{ cells: ['a', 'b'], line: 1 }, { cells: ['1', 'open\n3,4\n5,6'], line: 2 }], openQuote: { line: 2, swallowed: 2 } },
  },
  {
    name: 'an open quote at the end of a text that ends with a line end does not count a line after it',
    text: 'a\n"x\ny\n',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: ['x\ny\n'], line: 2 }], openQuote: { line: 2, swallowed: 1 } },
  },
  {
    name: 'the README example: a long row, a short row and an open quote',
    text: 'id,score,score\nx,1,2,,9\ny\n"open\nz,3',
    want: {
      records: [{ cells: ['id', 'score', 'score'], line: 1 }, { cells: ['x', '1', '2', '', '9'], line: 2 }, { cells: ['y'], line: 3 }, { cells: ['open\nz,3'], line: 4 }],
      openQuote: { line: 4, swallowed: 1 },
    },
  },
  {
    name: 'an open quote on the last line, with nothing after it: one empty cell, still open',
    text: 'a\n"',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: [''], line: 2 }], openQuote: { line: 2, swallowed: 0 } },
  },
  {
    name: 'an open quote whose cell ends in CRLF',
    text: 'a\r\n"x\r\n',
    want: { records: [{ cells: ['a'], line: 1 }, { cells: ['x\r\n'], line: 2 }], openQuote: { line: 2, swallowed: 0 } },
  },
];

describe('readCSVRecords — the cells by position, with counts and lines', () => {
  it.each(CASES)('$name', ({ text, delimiter, want }) => {
    expect(readCSVRecords(text, delimiter === undefined ? {} : { delimiter })).toEqual(want);
  });

  it('a header named __proto__ or constructor is a cell like any other, and the records are arrays', () => {
    const { records } = readCSVRecords('__proto__,constructor,toString,valueOf\n1,2,3,4\n');
    expect(records[0]!.cells).toEqual(['__proto__', 'constructor', 'toString', 'valueOf']);
    expect(records[1]!.cells).toEqual(['1', '2', '3', '4']);
    expect(Array.isArray(records[1]!.cells)).toBe(true);
  });

  it('parseCSV keys the same records: a repeated header keeps the last cell under its name, a long row loses its extra cells there', () => {
    // what parseCSV has always answered — the reader is where the rest is
    expect(parseCSV('id,score,score\nx,1,2\n').rows).toEqual([{ id: 'x', score: '2' }]);
    expect(parseCSV('a,b\n1,2,3\n').rows).toEqual([{ a: '1', b: '2' }]);
    expect(readCSVRecords('a,b\n1,2,3\n').records[1]!.cells).toHaveLength(3);
  });

  it('a hostile header still lands as an own cell through parseCSV and parseCSVTyped', () => {
    const parsed = parseCSV('__proto__,constructor\n5,6\n');
    expect(Object.hasOwn(parsed.rows[0]!, '__proto__')).toBe(true);
    expect(parsed.rows[0]!['__proto__']).toBe('5');
    expect(Object.getPrototypeOf(parsed.rows[0])).toBe(Object.prototype);
    expect(parseCSVTyped('__proto__,constructor\n5,6\n').rows[0]!['constructor']).toBe(6);
  });

  it('parseCSV keeps its own reading of a last "" line: no row without a line end after it, as it always was', () => {
    expect(parseCSV('h\nx\n""').rows).toEqual([{ h: 'x' }]);
    expect(parseCSV('h\nx\n""\n').rows).toEqual([{ h: 'x' }, { h: '' }]);
    expect(readCSVRecords('h\nx\n""').records).toHaveLength(3);
  });

  it.each([
    ['', 'is empty'],
    [';;', 'is 2 characters long'],
    ['\u{1F600}', 'is 2 characters long'],
    ['"', 'is the quote'],
    ['\r', 'ends a line'],
    ['\n', 'ends a line'],
  ])('refuses the delimiter %j in a sentence: it %s', (delimiter, problem) => {
    expect(() => readCSVRecords('a\n1', { delimiter })).toThrow(
      new RangeError(`readCSVRecords: the delimiter ${JSON.stringify(delimiter)} ${problem} — a delimiter is exactly one character, and not a quote, a carriage return or a line feed`),
    );
  });

  it('refuses a delimiter that is not text', () => {
    expect(() => readCSVRecords('a', { delimiter: 9 as unknown as string })).toThrow(/the delimiter 9 is not text/);
  });

  it('parseCSV keeps its old reading of those delimiters: an empty or longer one never matches, so every line is one cell', () => {
    expect(parseCSV('a;b\n1;2', { delimiter: '' }).rows).toEqual([{ 'a;b': '1;2' }]);
    expect(parseCSV('a;;b\n1;;2', { delimiter: ';;' }).rows).toEqual([{ 'a;;b': '1;;2' }]);
    expect(parseCSV('a\tb\n1\t2', { delimiter: '\t' }).rows).toEqual([{ a: '1', b: '2' }]);
  });
});

// ── the generated comparison: parseCSV on the reader against parseCSV as it was ──

/**
 * `parseCSV` exactly as it shipped before it was built on `readCSVRecords` —
 * the oracle. Kept here, word for word in its logic, so the comparison below
 * is against the old code and not against a description of it.
 */
function parseCSVAsItWas(text: string, options: { delimiter?: string } = {}): { header: string[]; rows: Record<string, string>[] } {
  const delimiter = options.delimiter ?? ',';
  const src = text.startsWith('﻿') ? text.slice(1) : text;
  const rows: string[][] = [];
  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  let i = 0;
  const n = src.length;
  const endField = () => {
    row.push(field);
    field = '';
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  while (i < n) {
    const c = src[i]!;
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"' && field.length === 0) {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (c === delimiter) {
      endField();
      i += 1;
      continue;
    }
    if (c === '\r') {
      endRow();
      i += src[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    if (c === '\n') {
      endRow();
      i += 1;
      continue;
    }
    field += c;
    i += 1;
  }
  if (field.length > 0 || row.length > 0) endRow();
  const [header, ...dataRows] = rows;
  if (!header) return { header: [], rows: [] };
  const parsedRows = dataRows.map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, idx) => {
      Object.defineProperty(obj, h, { value: r[idx] ?? '', writable: true, enumerable: true, configurable: true });
    });
    return obj;
  });
  return { header, rows: parsedRows };
}

/** A small seeded generator (a linear congruential one), so a failing case names its seed and runs again. */
function generator(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** The pieces a random text is made of: every character the tokenizer has a rule for, and plain text around them. */
const PIECES = ['a', 'b', 'x y', '1', '"', '""', ',', ';', '\n', '\r\n', '\r', '', ' ', '__proto__', 'constructor'] as const;

function randomText(seed: number): string {
  const next = generator(seed);
  const length = Math.floor(next() * 40);
  let text = next() < 0.15 ? '﻿' : '';
  for (let k = 0; k < length; k += 1) text += PIECES[Math.floor(next() * PIECES.length)];
  return text;
}

/** The line each record starts on, counted independently of the reader: lines before the record's first character. */
function linesBefore(text: string, offset: number): number {
  const before = text.slice(0, offset);
  return 1 + (before.match(/\r\n|\r|\n/g)?.length ?? 0);
}

describe('parseCSV on the reader — unchanged for every input, on random text', () => {
  it('equals the old parser on 4,000 random texts (quotes, CRLF, a BOM, empty lines, both delimiters)', () => {
    for (let seed = 1; seed <= 4000; seed += 1) {
      const text = randomText(seed);
      const delimiter = seed % 3 === 0 ? ';' : ',';
      const was = parseCSVAsItWas(text, { delimiter });
      const now = parseCSV(text, { delimiter });
      expect({ seed, header: now.header, rows: now.rows }).toEqual({ seed, header: was.header, rows: was.rows });
      // own keys in the same order, `__proto__` included — `toEqual` alone would not see an inherited cell
      now.rows.forEach((row, k) => expect(Object.keys(row)).toEqual(Object.keys(was.rows[k]!)));
    }
  });

  it('on random texts with no quotes, every record starts on the line an independent count gives', () => {
    for (let seed = 1; seed <= 2000; seed += 1) {
      const text = randomText(seed).replaceAll('"', '').replace(/^﻿/, '');
      const { records, openQuote } = readCSVRecords(text);
      expect(openQuote).toBeUndefined();
      // without quotes a record starts right after the previous line end; the starting offsets are read off the text itself
      const starts = [0];
      for (const m of text.matchAll(/\r\n|\r|\n/g)) starts.push(m.index + m[0].length);
      const expected = starts.filter((at, k) => k < starts.length - 1 || at < text.length).map((at) => linesBefore(text, at));
      expect({ seed, lines: records.map((r) => r.line) }).toEqual({ seed, lines: expected });
    }
  });
});
