/**
 * THE THREE STEPS A PERSON FILLS IN — bring data, check and describe, visualize.
 *
 * Drawing only. Every judgement these panels show was made in `steps.ts` and
 * every sentence they print came back from there or from the library; nothing
 * in this file decides whether anything is allowed. That separation is what
 * lets the suite hold the rules without a screen and hold the screen without
 * restating a rule.
 *
 * The fourth step has no panel here: it is a desk, and the desk is a whole
 * package of its own.
 */
import type { MakeDraft, MakeView, MakeChartKind } from './types.js';
import type { ChartProposal } from 'vizfootprint/def';
import type { BuiltinAnalysisName } from 'vizfootprint/calculations';
import type { ReactNode } from 'react';
import { card, field, box, note, Choice } from './panels/fields.js';
import { T } from '../desk/tokens.js';
import { MAKE_CHART_KIND_NAMES, MAKE_CHART_KINDS, MAKE_ANALYSES, ANALYSIS_OPTIONS, proposalsFor, fitsForView } from './steps.js';
export { type DataStepProps, DataStep } from './panels/data.js';
export { type ColumnsStepProps, ColumnsStep } from './panels/columns.js';

// ── step 3 ──────────────────────────────────────────────────────────────────

export interface ViewsStepProps {
  readonly draft: MakeDraft;
  readonly analysisKind: string;
  readonly analysisOptions: Readonly<Record<string, string>>;
  readonly onView: (index: number, patch: Partial<MakeView>) => void;
  readonly onAdd: (kind: MakeChartKind) => void;
  readonly onRemove: (index: number) => void;
  readonly onAnalysis: (kind: string, options: Readonly<Record<string, string>>) => void;
  readonly onWords: (patch: { readonly title?: string; readonly caption?: string }) => void;
  /** A person took one of the offered charts. It becomes an ordinary chart in the draft — nothing else happens. */
  readonly onTake: (proposal: ChartProposal) => void;
}

/**
 * VISUALIZE — what this table can carry, offered first; then pick a kind, bind
 * its channels, and say what the dashboard is about.
 *
 * The offer is above the picker because a person who has just declared six
 * columns knows what they MEAN and not yet what they can draw, and the plane
 * knows the second. Nothing is chosen for them: taking one is a click, and the
 * picker underneath is untouched for anybody who wants something else.
 */
export function ViewsStep({ draft, analysisKind, analysisOptions, onView, onAdd, onRemove, onAnalysis, onWords, onTake }: ViewsStepProps): ReactNode {
  const names = draft.columns.map((c) => c.name);
  return (
    <section data-vzf="make-step-views">
      <Offers draft={draft} onTake={onTake} />

      <div style={card}>
        <label style={field}>
          What is this dashboard called?{' '}
          <input style={box} value={draft.title} onChange={(e) => onWords({ title: e.target.value })} aria-label="the dashboard's title" />
        </label>
        <label style={field}>
          And what does it show?{' '}
          <input style={{ ...box, width: '60%' }} value={draft.caption} onChange={(e) => onWords({ caption: e.target.value })} aria-label="the dashboard's summary" />
        </label>
        <p style={{ ...note, margin: 0 }}>Both are declared prose with you as their author — the desk shows them, and says so when a selection has left them behind.</p>
      </div>

      {draft.views.map((view, index) => (
        <ViewCard key={index} draft={draft} view={view} index={index} names={names} onView={onView} onRemove={onRemove} />
      ))}

      <div style={{ display: 'flex', gap: T.gapSm, flexWrap: 'wrap', marginBottom: T.gap }}>
        {MAKE_CHART_KIND_NAMES.map((kind) => (
          <button key={kind} type="button" style={{ ...box, cursor: 'pointer' }} onClick={() => onAdd(kind)}>
            ＋ a {kind} — {MAKE_CHART_KINDS[kind].says}
          </button>
        ))}
      </div>

      <div style={card} data-vzf="make-analysis">
        {/* The options go with the kind: a `k` left over from clustering is not an option of `formula`, and the
            library's own door refuses it by name two steps later with nothing on screen to clear. The chart-kind
            Choice below drops its bindings for the same reason — changing a kind is changing what is being said. */}
        <Choice label="Run an analysis" value={analysisKind} options={['', ...MAKE_ANALYSES]} said="— none —" onChange={(v) => onAnalysis(v, {})} />
        <p style={{ ...note, margin: 0 }}>
          These are the ones a definition can NAME over ONE table and fill in from boxes, because they are data. Anything else is a developer’s: an analysis with code in it is written in TypeScript and passed to the build, and no wizard can write one for you. Four that a definition CAN name are still not here: the two that read a second table (a layout, and bringing a related table’s columns over) need a declared relation, and a wizard that brought one file has nothing to relate it to; the two whose content is a TREE (a derived column, and an aggregate table of one row per group) are the sheet’s, where the table’s columns and their types are on screen beside the tree being written — `working out` above is the sentence form of the first of them.
        </p>
        {/* Own-key: `analysisKind` is a string a host may set, and a bare index would answer
            Object.prototype's own `toString` for that name — a function where a list belongs. */}
        {(Object.hasOwn(ANALYSIS_OPTIONS, analysisKind) ? (ANALYSIS_OPTIONS[analysisKind as BuiltinAnalysisName] ?? []) : []).map((option) =>
          option.of === 'column' ? (
            <Choice key={option.key} label={option.says} value={analysisOptions[option.key] ?? ''} options={['', ...names]} said="— not said —" onChange={(v) => onAnalysis(analysisKind, { ...analysisOptions, [option.key]: v })} />
          ) : (
            <label key={option.key} style={field}>
              {option.says}{' '}
              <input
                style={option.of === 'text' ? { ...box, width: '60%', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } : box}
                {...(option.of === 'number' ? { type: 'number' } : {})}
                value={analysisOptions[option.key] ?? ''}
                aria-label={option.says}
                onChange={(e) => onAnalysis(analysisKind, { ...analysisOptions, [option.key]: e.target.value })}
              />
            </label>
          ),
        )}
        {analysisKind === 'formula' ? (
          <p style={{ ...note, margin: 0 }} data-vzf="make-formula-columns">
            {names.length === 0 ? 'this table has no columns yet' : `Arithmetic (+ − × ÷), parentheses, and abs, log, max, min, round. The columns it may read: ${names.join(', ')}.`}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/** `x = week · y = cases`, the bindings of a proposal as one line. */
function bindingLine(proposal: ChartProposal): string {
  return Object.entries(proposal.channels)
    .map(([channel, field]) => `${channel} = ${field}`)
    .join(' · ');
}

/**
 * THE OFFER — charts this table can carry, before a person is asked to build
 * one, each with the reason it is offered.
 *
 * Every sentence here came from the library: `proposeCharts` composes
 * `whatFits` with the encoding plane's ranking policy, so the reason a person
 * reads under an offer is the same reason the plane would give an agent. This
 * component decides nothing — not even which offers to show, which is
 * `proposalsFor`'s limit — and it selects nothing: the person still chooses.
 */
function Offers({ draft, onTake }: { readonly draft: MakeDraft; readonly onTake: (proposal: ChartProposal) => void }): ReactNode {
  const { proposals, notEnumerated } = proposalsFor(draft);
  return (
    <div style={card} data-vzf="make-proposals">
      <p style={{ ...note, margin: 0 }}>
        Charts these columns can carry, worked out from what you declared — best first, and nothing is chosen for you. Take one and it becomes an ordinary chart below, which you can then rename, rebind or remove.
      </p>
      {proposals.length === 0 ? (
        <p style={note} data-vzf="make-no-proposals">
          nothing this wizard can draw fits these columns yet — bind a chart yourself below, or go back and declare more.
        </p>
      ) : null}
      {proposals.map((proposal) => (
        <div key={`${proposal.chartKind}:${bindingLine(proposal)}`} style={{ ...card, marginBottom: T.gapSm }} data-vzf="make-proposal">
          <div style={{ display: 'flex', gap: T.gap, alignItems: 'baseline', flexWrap: 'wrap' }}>
            <strong style={{ fontSize: T.textLg }}>a {proposal.chartKind}</strong>
            <span style={{ fontSize: T.textMd }}>{bindingLine(proposal)}</span>
            <button type="button" style={{ ...box, cursor: 'pointer' }} aria-label={`take the ${proposal.chartKind} of ${bindingLine(proposal)}`} onClick={() => onTake(proposal)}>
              Take this {proposal.chartKind}
            </button>
          </div>
          <ul style={{ ...note, margin: `${T.gapSm} 0 0`, paddingLeft: 18 }}>
            {Object.entries(proposal.reasons).map(([channel, sentence]) => (
              <li key={channel}>{sentence}</li>
            ))}
          </ul>
        </div>
      ))}
      {notEnumerated.map((sentence) => (
        <p key={sentence} style={{ ...note, margin: `${T.gapSm} 0 0` }} data-vzf="make-not-enumerated">
          {sentence}
        </p>
      ))}
    </div>
  );
}

/** One chart being wired: its name, its kind, and a column on each of its channels — with the plane's verdict on every option. */
function ViewCard({ draft, view, index, names, onView, onRemove }: { readonly draft: MakeDraft; readonly view: MakeView; readonly index: number; readonly names: readonly string[]; readonly onView: ViewsStepProps['onView']; readonly onRemove: ViewsStepProps['onRemove'] }): ReactNode {
  const fits = fitsForView(draft, view);
  return (
    <div style={card} data-vzf="make-view">
      <div style={{ display: 'flex', gap: T.gap, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <label style={field}>
          called{' '}
          <input style={box} value={view.id} onChange={(e) => onView(index, { id: e.target.value })} aria-label={`the name of chart ${String(index + 1)}`} />
        </label>
        <label style={field}>
          titled{' '}
          <input style={box} value={view.label} onChange={(e) => onView(index, { label: e.target.value })} aria-label={`the title of chart ${String(index + 1)}`} />
        </label>
        <Choice label="drawn as" name={`how chart ${String(index + 1)} is drawn`} value={view.chartKind} options={[...MAKE_CHART_KIND_NAMES]} said="" onChange={(v) => onView(index, { chartKind: v as MakeChartKind, bindings: {} })} />
        <button type="button" style={{ ...box, cursor: 'pointer', color: T.danger }} onClick={() => onRemove(index)}>
          remove
        </button>
      </div>
      {/* the ENTRIES the plane answered with, in the order it was asked — never a
          lookup by name, which would need a fallback that can never fire */}
      {Object.entries(fits).map(([channel, verdicts]) => (
        <div key={channel}>
          <label style={field}>
            on {channel}{' '}
            <select
              style={box}
              aria-label={`${channel} of ${view.id}`}
              value={view.bindings[channel] ?? ''}
              onChange={(e) => onView(index, { bindings: { ...view.bindings, [channel]: e.target.value } })}
            >
              <option value="">— nothing yet —</option>
              {names.map((name) => {
                const fit = verdicts.find((f) => f.field === name);
                const refused = fit !== undefined && !fit.ok;
                return (
                  <option key={name} value={name} disabled={refused} title={fit?.because ?? ''}>
                    {name}
                    {refused ? ' — refused' : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <ul style={{ ...note, margin: `0 0 ${T.gap}`, paddingLeft: 18 }}>
            {verdicts
              .filter((f) => !f.ok)
              .map((f) => (
                <li key={f.field}>{f.because}</li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
