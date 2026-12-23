/**
 * `<ColumnFilter>` — a condition on any column of a table, set by a person:
 * at least, at most, more than, less than, between (each end kept unless the
 * person leaves it out), equal to, not equal to, one of; on a date, the bounds
 * and "on the UTC day".
 *
 * An agent can set a condition on any column; a person used to be able to
 * select only through a chart that draws the column. This control closes that:
 * the condition is the `ChartEmission` a chart would emit (the core's rule,
 * `vizfootprint/session` · `conditionEmission`, taken through `./columnCondition.ts`),
 * handed to `onEmit`, which a host wires to `view.emit(address, emission)` —
 * the door every chart lands through. The session holds it as the selection of
 * that address, as it holds an agent's act on a declared view that draws no
 * chart, so the chips, the commit log, the history reader's sentence and step
 * back and forward all treat it as any selection. One condition per address: a
 * second one replaces the first, as a second brush does.
 *
 * Only what the column's type allows is offered, and a value the column cannot
 * hold is refused in a sentence before anything lands. One press of the button
 * is one act; typing lands nothing. WHAT IS SHOWN IS WHAT LANDS: the typed
 * text belongs to the column it was typed for, of the type it had then, so
 * another column (chosen, or the one left when the host drops the chosen
 * column) starts from its own default, an empty box or `true`, and a true/false
 * column lands the option its list shows. A column the host drops is
 * forgotten, with its text: the control stays on the column it moved to, and
 * the dropped column, if the host sends it back, starts from its own default
 * when the person chooses it again. Every part is labelled, and the sentence
 * (a refusal here, or the session's own) is read out in a status line.
 *
 * WHAT IS IN FORCE IS SAID. Handed the selection the session holds on the
 * control's address (`selection`), the control says it in the words the commit
 * log and the history reader say for it (`commitWords`, one owner), as
 * plain text after its status line, and offers to clear it (`onClear`, wired
 * to `view.clear(address)`; the button's name repeats the words).
 *
 * IT IS A PLACE A POINTER SHOWS A CONDITION AT. Each column option carries
 * `data-field`, `data-type` (its declared type) and `data-conditions` (the
 * comparisons that type is offered, space-separated), so `placementOf`
 * (`vizfootprint/ui/pointer`) finds the panel that makes an agent's condition
 * and highlights it there, whatever column the form shows now. A panel that
 * cannot land a condition (`readOnly`, or no `onEmit`) carries none of them:
 * it is not where a person makes one, and the pointer finds no place there.
 */
import { useId, useState } from 'react';
import type { JSX, FormEvent } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { WordsOptions } from 'vizfootprint/session';
import type { ColumnView, SelectionView } from '../adapter/types.js';
import { heardWrite } from '../primitives/unknownWrite.js';
import { commitWords } from './format.js';
import { conditionColumnName, conditionEmission, conditionsFor, conditionWords, type ConditionOperator } from './columnCondition.js';

/** What the person has set for one column: the typed text, and which ends a between leaves out. */
interface Entry {
  readonly field?: string;
  readonly type?: string;
  readonly text: string;
  readonly to: string;
  readonly leavesOutLow: boolean;
  readonly leavesOutHigh: boolean;
}

const EMPTY: Entry = { text: '', to: '', leavesOutLow: false, leavesOutHigh: false };

/** What landing an act may answer: the session's refusal is said in the control's status line. */
export type ColumnFilterOutcome = { readonly ok: true } | { readonly ok: false; readonly sentence: string };

export interface ColumnFilterProps {
  /** The table's columns as the session projects them (`state.columns[table]`); each is named by its declared label. */
  readonly columns: readonly ColumnView[];
  /** Land the condition: wire to `(e) => view.emit(address, e)`, the door a chart lands through. Its answer, when it refuses, is said. */
  readonly onEmit?: (emission: ChartEmission) => void | Promise<ColumnFilterOutcome | void>;
  /** The control's accessible name. Default `filter by a condition`. */
  readonly label?: string;
  /** The selection the session holds on the control's address (`state.selections.find((s) => s.viewId === address)`): said in words while it is in force. */
  readonly selection?: SelectionView;
  /**
   * The name a person knows each view by, by view id (the library's one shape,
   * `WordsOptions`): the condition in force names the view it holds on,
   * `in force: price = at least 150 on "Sales by month"`. Without it the line reads as before.
   */
  readonly labels?: WordsOptions['labels'];
  /** Clear the condition in force: wire to `() => view.clear(address)`. Without it no clear button shows. */
  readonly onClear?: () => void;
  /** Present mode: show the control, land nothing. */
  readonly readOnly?: boolean;
  readonly className?: string;
}

export function ColumnFilter({ columns, onEmit, selection, labels, onClear, label = 'filter by a condition', readOnly = false, className }: ColumnFilterProps): JSX.Element {
  // a column of no declared type is offered nothing, so it is not offered at all
  const offered = columns.filter((c) => conditionsFor(c.type).length > 0);
  const [field, setField] = useState<string | undefined>(undefined);
  const [chosen, setChosen] = useState<ConditionOperator | undefined>(undefined);
  // the typed text (and which ends a between leaves out) and the column it was set for, with that
  // column's type: another column, or the same column of another type, reads none of it
  const [entry, setEntry] = useState<Entry>(EMPTY);
  const [said, setSaid] = useState('');
  const id = useId();
  const column = offered.find((c) => c.field === field) ?? offered[0];
  if (field !== undefined && column?.field !== field) {
    // the host dropped the chosen column: forget it and all that was set for it, and stay on the column
    // the control moved to, so a column that comes back never takes the control back on its own
    setField(column?.field);
    setChosen(undefined);
    setEntry(EMPTY);
    setSaid('');
  }
  // a cleared clause is no condition: nothing is in force. `null` at the TOP of a selection's value is the
  // wire's one spelling of "cleared" for EVERY kind, a point included (`vizfootprint/branches` · fold's
  // `isClearedSelection`; a point's IS NULL is the clause tier's, `pointValueFromWire`), so the session never
  // lists a selection holding it; a host's hand-built one is read by the same law
  const inForce = selection === undefined || selection.value === null ? undefined : commitWords(selection, labels);
  // plain text, read where it stands: the control's one status line stays the sentence of its last press
  const held = inForce !== undefined && (
    <>
      <span className="vzf-colfilter-inforce" data-vzf="column-filter-in-force">
        in force: {inForce}
      </span>
      {onClear !== undefined && (
        <>
          {' '}
          <button type="button" disabled={readOnly} onClick={onClear} aria-label={`clear the condition ${inForce}`} data-vzf="column-filter-clear">
            clear
          </button>
        </>
      )}
    </>
  );
  if (column === undefined) {
    return (
      <p className={`vzf vzf-colfilter vzf-soft${className ? ' ' + className : ''}`} role="note" data-vzf="column-filter">
        <span>no column of a declared type to set a condition on</span>
        {held && <>{' · '}{held}</>}
      </p>
    );
  }
  const name = conditionColumnName(column);
  const ops = conditionsFor(column.type);
  const is = chosen !== undefined && ops.includes(chosen) ? chosen : ops[0]!;
  const truth = column.type === 'boolean';
  const own = entry.field === column.field && entry.type === column.type;
  const { text, to, leavesOutLow, leavesOutHigh } = own ? entry : EMPTY;
  // a true/false column shows `true` until `false` is chosen, and lands what it shows
  const shown = truth ? (text === 'false' ? 'false' : 'true') : text;
  // any part set by the person holds the control on this column, so the host's next order of the
  // columns does not move what they are setting
  const set = (part: Partial<Entry>): void => {
    setField(column.field);
    setEntry({ text, to, leavesOutLow, leavesOutHigh, ...part, field: column.field, type: column.type });
  };
  const chooseColumn = (next: string): void => {
    setField(next);
    setEntry(EMPTY);
    setSaid('');
  };

  // a person can land a condition here: only then is it a place a pointer shows one at
  const lands = !readOnly && onEmit !== undefined;

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const answer = conditionEmission({ column, is, text: shown, to, leavesOutLow, leavesOutHigh });
    if (!answer.ok) {
      setSaid(answer.sentence);
      return;
    }
    setSaid('');
    void heardWrite(() => onEmit?.(answer.emission)).then((outcome) => {
      if (outcome !== undefined && !outcome.ok) setSaid(outcome.sentence);
    });
  };

  return (
    <form className={`vzf vzf-colfilter${className ? ' ' + className : ''}`} aria-label={label} data-vzf="column-filter" onSubmit={submit}>
      <select value={column.field} disabled={readOnly} onChange={(e) => chooseColumn(e.target.value)} aria-label="column" data-vzf="column-filter-column">
        {offered.map((c) => (
          // the place a pointer shows a condition at: the column, its declared type and the comparisons it is offered
          <option key={c.field} value={c.field} {...(lands ? { 'data-field': c.field, 'data-type': c.type, 'data-conditions': conditionsFor(c.type).join(' ') } : {})}>
            {conditionColumnName(c)}
          </option>
        ))}
      </select>{' '}
      <select value={is} disabled={readOnly} onChange={(e) => {
          setField(column.field);
          setChosen(e.target.value as ConditionOperator);
        }} aria-label={`comparison for ${name}`}>
        {ops.map((op) => (
          <option key={op} value={op}>
            {conditionWords(op, column.type)}
          </option>
        ))}
      </select>{' '}
      {truth ? (
        <select value={shown} disabled={readOnly} onChange={(e) => set({ text: e.target.value })} aria-label={`value for ${name}`}>
          <option value="true">true</option>
          <option value="false">false</option>
        </select>
      ) : (
        <input
          value={text}
          disabled={readOnly}
          onChange={(e) => set({ text: e.target.value })}
          aria-label={is === 'one-of' ? `values for ${name}, separated by commas` : is === 'between' ? `low end for ${name}` : `value for ${name}`}
          aria-describedby={`${id}-said`}
          {...(column.type === 'date' ? { placeholder: 'YYYY-MM-DD' } : {})}
        />
      )}
      {is === 'between' && (
        <>
          {' and '}
          <input value={to} disabled={readOnly} onChange={(e) => set({ to: e.target.value })} aria-label={`high end for ${name}`} aria-describedby={`${id}-said`} {...(column.type === 'date' ? { placeholder: 'YYYY-MM-DD' } : {})} />{' '}
          <label>
            <input type="checkbox" checked={leavesOutLow} disabled={readOnly} onChange={(e) => set({ leavesOutLow: e.target.checked })} aria-label={`leave out the low end for ${name}`} aria-describedby={`${id}-said`} /> leave out the low end
          </label>{' '}
          <label>
            <input type="checkbox" checked={leavesOutHigh} disabled={readOnly} onChange={(e) => set({ leavesOutHigh: e.target.checked })} aria-label={`leave out the high end for ${name}`} aria-describedby={`${id}-said`} /> leave out the high end
          </label>
        </>
      )}{' '}
      <button type="submit" disabled={readOnly || onEmit === undefined} data-vzf="column-filter-add">
        set condition
      </button>
      <span id={`${id}-said`} role="status" className="vzf-colfilter-said">
        {said}
      </span>
      {held && <> {held}</>}
    </form>
  );
}
