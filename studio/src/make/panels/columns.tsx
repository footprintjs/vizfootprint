import type { MakeDraft, MakeColumn } from '../types.js';
import type { ReactNode } from 'react';
import { note, card, Choice, field, box, TYPES, ROLES, SCALES } from './fields.js';
import { T } from '../../desk/tokens.js';
import type { ColumnType, ColumnRole, ColumnScale } from 'vizfootprint/data';

// ── step 2 ──────────────────────────────────────────────────────────────────

export interface ColumnsStepProps {
  readonly draft: MakeDraft;
  /** What each column READ as — printed beside what the person declares, never replaced by it. */
  readonly sniffed: Readonly<Record<string, string>>;
  readonly absenceField: string;
  readonly absenceStates: string;
  readonly onColumn: (name: string, patch: Partial<MakeColumn>) => void;
  readonly onAbsence: (field: string, states: string) => void;
}

/**
 * CHECK AND DESCRIBE — the person declares, over the sniff.
 *
 * The sniffed type is printed beside the declared one rather than replaced by
 * it, because they are two different statements: what the data looks like, and
 * what somebody says it is.
 */
export function ColumnsStep({ draft, sniffed, absenceField, absenceStates, onColumn, onAbsence }: ColumnsStepProps): ReactNode {
  return (
    <section data-vzf="make-step-columns">
      <p style={note}>
        Say what each column IS. Nothing here is filled in for you: a role this wizard guessed at would be a guess the dashboard repeats in every sentence it writes, so a column with no role stops the next step.
      </p>
      <div style={card} data-vzf="make-absence">
        <p style={{ ...note, margin: 0 }}>
          If one column carries “there is no value here”, name it — its role is then DERIVED, not chosen, and the library will refuse to put it on an axis, because “unavailable” is not a low number.
        </p>
        <Choice label="the absence column" value={absenceField} options={['', ...draft.columns.map((c) => c.name)]} said="— none —" onChange={(v) => onAbsence(v, absenceStates)} />
        <label style={field}>
          the words it may say{' '}
          <input style={box} value={absenceStates} onChange={(e) => onAbsence(absenceField, e.target.value)} aria-label="the absence vocabulary" />
        </label>
      </div>
      {draft.columns.map((column) => (
        <div key={column.name} style={card}>
          <strong style={{ fontSize: T.textLg }}>{column.name}</strong>{' '}
          <span style={{ fontSize: T.textMd, opacity: 0.72 }}>reads as {sniffed[column.name]}</span>
          {absenceField === column.name ? (
            <p style={{ ...note, margin: `${T.gapSm} 0 0` }}>the absence column — its role is absence, derived from the vocabulary above</p>
          ) : (
            <div style={{ display: 'flex', gap: T.gap, flexWrap: 'wrap', marginTop: T.gapSm }}>
              <Choice label="is a" name={`${column.name} is a`} value={column.type ?? ''} options={TYPES} said="— as it reads —" onChange={(v) => onColumn(column.name, { type: v === '' ? undefined : (v as ColumnType) })} />
              <Choice label="its role" name={`the role of ${column.name}`} value={column.role ?? ''} options={ROLES} said="— not said —" onChange={(v) => onColumn(column.name, { role: v === '' ? undefined : (v as ColumnRole) })} />
              <Choice label="its scale" name={`the scale of ${column.name}`} value={column.scale ?? ''} options={SCALES} said="— from its type —" onChange={(v) => onColumn(column.name, { scale: v === '' ? undefined : (v as ColumnScale) })} />
              <label style={field}>
                called{' '}
                <input style={box} value={column.label ?? ''} onChange={(e) => onColumn(column.name, { label: e.target.value })} aria-label={`what to call ${column.name}`} />
              </label>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
