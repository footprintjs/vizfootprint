// Export only rows that the two public Viz engines independently reproduce.
import { deepStrictEqual } from 'node:assert';
import { writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { openDirectory } from './directory.mjs';

if (!process.argv[2]) throw Error('Pass an existing output folder');
const out = resolve(process.argv[2]);
const sql = await openDirectory();
try {
  const memory = await openDirectory('memory');
  try {
    const rows = await sql.details();
    deepStrictEqual(rows, await memory.details());
    const areas = [...new Set(rows.map(r => r.area))];
    const selections = await Promise.all(areas.map(area => sql.details(area)));
    deepStrictEqual(rows, selections.flat());
    const fields = Object.keys(rows[0]);
    const quote = x => x === null ? '' : '"' + x.replaceAll('"', '""') + '"';
    const lines = [fields.join(','), ...rows.map(row => fields.map(k => quote(row[k])).join(','))];
    await writeFile(join(out, 'uae-institutions.csv'), '\uFEFF' + lines.join('\r\n') + '\r\n');
    await writeFile(join(out, 'uae-institutions.json'), JSON.stringify(rows, null, 2) + '\n');
    console.log(sql.engine, memory.engine, rows.length, 'rows', selections.map(s => s.length));
  } finally { await memory.close(); }
} finally { await sql.close(); }
