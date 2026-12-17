import type { MakeDraft, MakeReading } from '../types.js';
import type { ReactNode } from 'react';
import { note, field, box, card, cell, shown, spanOf } from './fields.js';
import { MAKE_CEILING_SENTENCE, ceilingVerdict } from '../steps.js';
import { T } from '../../desk/tokens.js';

// ── step 1 ──────────────────────────────────────────────────────────────────

export interface DataStepProps {
  readonly draft: MakeDraft;
  readonly reading: MakeReading | null;
  readonly onCsv: (text: string) => void;
  readonly onRead: () => void;
}

/**
 * BRING DATA — and, before anything else, what this desk can carry.
 *
 * The ceiling is the first sentence on the page rather than a warning after a
 * large file has been read, because the only useful moment to hear it is before
 * choosing the file.
 */
export function DataStep({ draft, reading, onCsv, onRead }: DataStepProps): ReactNode {
  const pick = (files: FileList | null): void => {
    const file = files === null ? undefined : files[0];
    if (file === undefined) return;
    // `FileReader` rather than `file.text()`: the promise form is the nicer one
    // and is not everywhere this code has to run (jsdom, where the suite lives,
    // has a `File` without it). The same rule the payload codec keeps — use what
    // the SMALLEST runtime has, so the tested path is the shipped path.
    const reader = new FileReader();
    reader.addEventListener('load', () => onCsv(String(reader.result)));
    reader.readAsText(file);
  };
  return (
    <section data-vzf="make-step-data">
      <p style={{ ...note, opacity: 1 }} data-vzf="make-ceiling">
        {MAKE_CEILING_SENTENCE}
      </p>
      <label style={field}>
        Paste a CSV
        <textarea style={{ ...box, display: 'block', width: '100%', minHeight: 140, marginTop: T.gapSm }} value={draft.csv} onChange={(e) => onCsv(e.target.value)} aria-label="the CSV" />
      </label>
      <label style={field}>
        …or choose a file <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => pick(e.target.files)} />
      </label>
      <button type="button" style={{ ...box, cursor: 'pointer' }} onClick={onRead}>
        Read this table
      </button>
      {reading === null ? null : <Description reading={reading} />}
    </section>
  );
}

/** What arrived — every column the table has, in the words `describeTable` used. */
function Description({ reading }: { readonly reading: MakeReading }): ReactNode {
  const verdict = ceilingVerdict(reading.rows);
  return (
    <div style={card} data-vzf="make-description">
      <p style={{ ...note, color: verdict.level === 'fine' ? T.ok : verdict.level === 'watch' ? T.stale : T.danger }} data-vzf="make-ceiling-verdict">
        {verdict.sentence}
      </p>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            {['column', 'what it looks like', 'what it holds', 'how many different', 'least … greatest'].map((h) => (
              <th key={h} style={{ ...cell, opacity: 0.72 }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {reading.columns.map((c) => (
            <tr key={c.name}>
              <td style={cell}>{c.name}</td>
              <td style={cell}>{c.type}</td>
              <td style={cell}>{c.sample.map(shown).join(', ')}</td>
              <td style={cell}>
                {c.distinct}
                {c.distinctCapped ? ' or more — the count stops at the cap' : ''}
              </td>
              <td style={cell}>{spanOf(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
