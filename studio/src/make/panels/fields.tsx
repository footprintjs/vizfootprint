import type { ColumnType, ColumnRole, ColumnScale, ColumnDescription } from 'vizfootprint/data';
import { T } from '../../desk/tokens.js';
import { type ReactNode, useId } from 'react';

/** The type a person may DECLARE, over the sniff. `''` is "I have not said". */
export const TYPES: readonly (ColumnType | '')[] = ['', 'string', 'number', 'boolean', 'date', 'unknown'];
/** The roles a person may declare. `absence` is not here: it is DERIVED from the vocabulary, never chosen. */
export const ROLES: readonly (ColumnRole | '')[] = ['', 'identifier', 'dimension', 'measure'];
export const SCALES: readonly (ColumnScale | '')[] = ['', 'discrete', 'continuous'];

export const field: React.CSSProperties = { display: 'block', fontSize: T.textMd, marginBottom: T.gapSm };
export const box: React.CSSProperties = { font: 'inherit', fontSize: T.textLg, padding: '4px 6px', border: `1px solid ${T.rule}`, borderRadius: T.radius, background: T.paper };
export const card: React.CSSProperties = { border: `1px solid ${T.rule}`, borderRadius: T.radius, padding: T.pad, marginBottom: T.gap, background: T.paper };
export const cell: React.CSSProperties = { padding: '4px 8px', borderBottom: `1px solid ${T.rule}`, textAlign: 'left', fontSize: T.textMd, verticalAlign: 'top' };
// `opacity` rather than a colour: the desk's seventeen tokens do not include a muted
// ink, and a wizard is not a reason to mint an eighteenth name for the whole package.
export const note: React.CSSProperties = { fontSize: T.textMd, opacity: 0.72, margin: `${T.gapSm} 0` };

/**
 * A `<select>` over a list of strings, with `''` drawn as "not said".
 *
 * `name` exists because the visible label is often the SHORT word ("its role")
 * and the same short word appears once per column: the accessible name has to
 * say which one, and it is the accessible name a person using a screen reader —
 * and a test — actually hears.
 */
export function Choice({ label, name, value, options, onChange, said }: { readonly label: string; readonly name?: string; readonly value: string; readonly options: readonly string[]; readonly onChange: (value: string) => void; readonly said: string }): ReactNode {
  const id = useId();
  return (
    <label htmlFor={id} style={field}>
      {label}{' '}
      <select id={id} aria-label={name ?? label} style={box} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o === '' ? said : o}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A value as a person reads it in a sample: a date is its day, everything else is its text. */
export function shown(value: unknown): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
}

/** The least and the greatest, when the column has them. */
export function spanOf(column: ColumnDescription): string {
  if (column.extent === undefined) return '';
  return `${shown(column.extent[0])} … ${shown(column.extent[1])}`;
}
