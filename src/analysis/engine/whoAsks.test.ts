/** WHO MAY KNOW THE ENGINE: the calculations. The definition, the session, `why` and the rest of the core do not name it, not even as a type. */
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
/** The calculations, and the record of a session, which is written with foottrace and loads nothing else. */
const CALCULATE = /^(analysis|calculations|derive|record)\//;
const NAMES_IT = /(?:from|import)\s*\(?\s*'(?:footprintjs|foottrace)(?:\/[^']*)?'|'[^']*\/analysis\/engine\/[^']*'/;

it('is asked for by nobody else', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !/\.(test|fixture|helpers)\.tsx?$/.test(file) && !CALCULATE.test(file));
  expect(files.length).toBeGreaterThan(500);
  expect(files.filter((file) => NAMES_IT.test(readFileSync(`${SRC}${file}`, 'utf8')))).toEqual([]);
});
