/**
 * Writes `data/loans.csv` from the seeded generator in `loans.mjs`, or checks it.
 *
 * Usage: node examples/story/gen-data.mjs           (writes data/loans.csv)
 *        node examples/story/gen-data.mjs --verify  (exits 1 if the file differs)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { LIMIT_DAYS, SEED, generateRows, generatedCsv, planted } from './loans.mjs';

export const CSV_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'loans.csv');

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const csv = generatedCsv();
  if (process.argv.includes('--verify')) {
    const same = readFileSync(CSV_PATH, 'utf8') === csv;
    console.log(same ? `${CSV_PATH} matches seed ${SEED}` : `${CSV_PATH} differs from what seed ${SEED} generates — run without --verify to rewrite it`);
    process.exit(same ? 0 : 1);
  }
  writeFileSync(CSV_PATH, csv);
  const rows = generateRows();
  const late = rows.filter((r) => r.days > LIMIT_DAYS);
  console.log(`wrote ${rows.length} loans -> ${CSV_PATH}`);
  console.log(`late (over ${LIMIT_DAYS} days): ${late.length}; of them in the planted pattern: ${late.filter(planted).length}`);
}
