import { readIdNames } from '../../../primitives/idNames.js';
import { countWords } from '../laws.js';
import type { Observation, Phase } from './observe.js';
import type { Preflight } from './preflight.js';
import { listenersLeft } from './spy.js';
import type { LayerConformanceCase, LayerConformanceStep, LayerConformanceStepName } from './types.js';

/** One case, asked directly (`preflight`) and drawn through the frame (`observe`), and how a sentence names it (`"run"`, or `[2]` for a case that could not be read). */
export interface CaseRun {
  readonly label: string;
  readonly c: LayerConformanceCase;
  readonly pre: Preflight;
  readonly seen: Observation;
}

type Drawn = Exclude<Observation, { readonly failed: string }>;

/** Why a case was not judged: it is not on the screen, a later draw failed it before the step could look (law 5), or it names no hover (law 5). */
type Skip = 'did not draw' | 'stopped drawing' | 'names no hover';

/** What one step made of one case: what failed (empty when it held), or why the case was not judged. */
type Verdict = { readonly failed: readonly string[] } | { readonly skipped: Skip };

const quoted = (text: string): string => `"${text}"`;

/** The case drew, or the step does not judge it: a step can only look at a layer that is on the screen. */
function onScreen(run: CaseRun, judge: (seen: Drawn) => readonly string[]): Verdict {
  if ('failed' in run.seen) return { skipped: 'did not draw' };
  return { failed: judge(run.seen) };
}

/** `draws`: the frame drew the case and its update, and no hook threw (unmount and the work it deferred included). A refusal another step owns (a fact, the words) is that step's. */
function draws(run: CaseRun): Verdict {
  const { pre, seen } = run;
  const failed = [...pre.threw];
  const add = (sentence: string): void => void (failed.includes(sentence) ? undefined : failed.push(sentence));
  if ('failed' in seen) {
    if (pre.refusedFor === undefined) add(seen.failed);
    return { failed };
  }
  if (seen.updated !== undefined && pre.updateRefusedFor === undefined) add(seen.updated);
  for (const sentence of [...seen.record.threw, ...seen.record.refused]) add(sentence);
  return { failed };
}

/** When an act was made, in words that say only what was seen. */
const PHASE_WORDS: Readonly<Record<Exclude<Phase, 'click'>, string>> = { draw: 'while it was drawn', hover: 'on a pointer hover', unmount: 'as it was unmounted' };

/** Law 1: no act while the frame draws it or a pointer hovers it; on a click, only emissions of the kinds its facts declare, with nothing else riding along. */
function callbacks(run: CaseRun): Verdict {
  const { declared } = run.pre;
  return onScreen(run, (seen) => {
    const failed: string[] = [];
    for (const act of seen.acts) {
      if (act.untied === true) failed.push(`it called ${act.verb} from deferred work the check could not tie to a phase (a promise, or a timer set outside its watch) — act in a reader's gesture, or from a timer, frame or microtask set in one`);
      else if (act.phase !== 'click') failed.push(`it called ${act.verb} ${act.from === undefined ? '' : `from ${act.from} it set `}${PHASE_WORDS[act.phase]} — an act is a reader's gesture, and a hover is never recorded`);
      else if (act.emission !== undefined) {
        if ('not' in act.emission) {
          failed.push(`it emitted ${act.emission.not}, which is not an emission`);
          continue;
        }
        const { kind, keys } = act.emission;
        if (!declared.includes(kind)) failed.push(`it emitted a ${kind}, which its facts do not declare in emissionKinds`);
        const extra = keys.filter((key) => key !== 'rawValue' && key !== 'encoding');
        if (extra.length > 0) failed.push(`its emission carried ${extra.map(quoted).join(', ')} — an emission carries only rawValue and encoding`);
      }
    }
    return [...new Set(failed)];
  });
}

/** Law 2: every report a list of sentences, none of them on the console or drawn in its own box; rows it cannot draw are said in the frame's list. */
function warnings(run: CaseRun): Verdict {
  return onScreen(run, (seen) => {
    const failed: string[] = [];
    const reports = seen.record.reports;
    const odd = reports.find((report) => 'not' in report);
    if (odd !== undefined && 'not' in odd) failed.push(`it reported ${odd.not}, which is not a list of sentences`);
    for (const line of seen.record.console) failed.push(`it wrote "${line}" to the console — a warning goes through context.report`);
    const drawn = reports.flatMap((report) => ('sentences' in report ? report.sentences : [])).find((sentence) => seen.text.includes(sentence));
    if (drawn !== undefined) failed.push(`it drew its warning "${drawn}" inside its own box — a warning goes to the frame's list, never into the picture`);
    if (run.c.cannotDraw === true && seen.listed.length === 0) failed.push("these rows hold a value it cannot draw, and the frame's warning list says nothing for it — say it through context.report");
    return failed;
  });
}

/** Law 3: words for every case, the same for the same layer, holding what the case asks; the mount is named by them, after the update too. */
function words(run: CaseRun): Verdict {
  if ('failed' in run.seen && run.pre.refusedFor === 'words') return { failed: run.pre.words };
  return onScreen(run, (seen) => {
    const failed = [...run.pre.words];
    const [now, later] = run.pre.descriptions ?? [];
    seen.names.forEach((name, i) => {
      // an update the frame refused has no name to read: its words say why (above)
      const meant = i === 0 ? now : later;
      if (typeof meant === 'string' && name !== meant) failed.push(`its mount is named ${quoted(String(name))} ${i === 0 ? '' : 'after the update '}and not by its description ${quoted(meant)}`);
    });
    return failed;
  });
}

/** Law 4: every fact present and of its type, its channels the ones it binds, its extent readable, its answer stable and its capabilities the same without rows. */
function facts(run: CaseRun): Verdict {
  // no facts to judge: `check` refused the spec or a hook threw, which `draws` says
  if (run.pre.answer === undefined && run.pre.facts.length === 0) return { skipped: 'did not draw' };
  return { failed: run.pre.facts };
}

/** Law 5: under the case's hover, the elements wearing the shared owner's `data-hovered` are the ones it names; once cleared, none. */
function hover(run: CaseRun): Verdict {
  const asked = run.c.hover;
  if ('failed' in run.seen) return { skipped: 'did not draw' };
  if (asked === undefined) return { skipped: 'names no hover' };
  if (run.seen.hover === undefined) return { skipped: 'stopped drawing' };
  return onScreen(run, (seen) => {
    const [during, after] = seen.hover!;
    const failed: string[] = [];
    for (const look of ['all', 'some'] as const) {
      if (during[look] !== asked[look]) failed.push(`under the hover ${JSON.stringify(asked.keys)}, ${String(during[look])} of its elements wear data-hovered="${look}", and the case expects ${String(asked[look])}`);
    }
    if (after.all + after.some > 0) failed.push(`after the hover cleared, ${String(after.all + after.some)} of its elements still wear data-hovered`);
    return failed;
  });
}

/**
 * An update's markup against a fresh mount's. The same markup, character for character, is the same drawing,
 * whatever its ids are and wherever they are written. Markup that differs is read up to the names of its ids
 * (`readIdNames`): an id is a name, and a layer that takes ids per instance (React's `useId`) names them
 * otherwise in a second mount. Where the names cannot be told from values (a declared id written in a place
 * it does not rename), the check refuses, which is a failure, in words.
 */
function sameDrawing(updated: string, fresh: string): string[] {
  if (updated === fresh) return [];
  const refusal = (sentence: string): string[] => [`its markup could not be compared with a fresh mount's up to the names of its ids: ${sentence}`];
  const [a, b] = [readIdNames(updated), readIdNames(fresh)];
  if ('refused' in a) return refusal(a.refused);
  if ('refused' in b) return refusal(b.refused);
  return a.markup === b.markup ? [] : ['an update to the next rows drew other markup than a fresh mount of them — redraw from the draw update is handed'];
}

/** Mount → update → unmount: drawn only inside its `<g>`, an update draws what a mount of the same rows draws, and nothing is left behind. */
function lifecycle(run: CaseRun): Verdict {
  return onScreen(run, (seen) => {
    const { record, markup } = seen;
    const failed: string[] = record.outside.map((write) => `it wrote ${write}, outside its <g>`);
    if (markup !== undefined) failed.push(...sameDrawing(markup[0], markup[1]));
    const left = record.g!.childNodes.length;
    if (left > 0) failed.push(`unmount left ${countWords(left, 'one node', 'nodes')} in its <g>`);
    for (const listener of listenersLeft(record)) failed.push(`unmount left ${listener}`);
    if (record.intervals.size > 0) failed.push(`unmount left ${countWords(record.intervals.size, 'an interval', 'intervals')} it set running — clear it at unmount`);
    if (record.pending.length > 0) failed.push(`after unmount, work it set (${[...new Set(record.pending.map((one) => one.what))].join(', ')}) kept setting more — stop it at unmount`);
    return [...new Set(failed)];
  });
}

const cases = (n: number): string => countWords(n, 'one case', 'cases');

/** The emissions a click drew out of the cases law 1 judged, every one of which drew. */
const emissionsOf = (judged: readonly CaseRun[]): number => judged.reduce((sum, run) => sum + (run.seen as Drawn).acts.filter((act) => act.emission !== undefined).length, 0);

/** What each phase drove, for a sentence that claims only what was watched. */
const WATCHED = 'its hooks, a reader\'s hover (pointer and mouse over, enter, move, out and leave; focus and blur) and click (down, up, click) on every element, and the timers, animation frames and microtasks it set in them';

/** What a step says when every case it judged held: true of every case it can appear for, counts included. */
const HELD: Readonly<Record<LayerConformanceStepName, (judged: readonly CaseRun[]) => string>> = {
  draws: (judged) => `${cases(judged.length)} drew, and no hook threw (unmount and the timers, frames and microtasks it set included)`,
  callbacks: (judged) => {
    const emitted = emissionsOf(judged);
    const clicks = emitted === 0 ? 'a click on every element emitted nothing' : `a click on every element emitted ${countWords(emitted, 'one emission', 'emissions')}, each of a kind its facts declare`;
    return `on ${cases(judged.length)}, nothing acted while it was drawn, hovered or unmounted, nor from a timer, frame or microtask it set then, nor, until the check finished, from work it could not tie to a phase, and ${clicks}`;
  },
  warnings: (judged) => {
    const undrawable = judged.filter((run) => run.c.cannotDraw === true).length;
    const said = undrawable === 0 ? 'no case holds a value it cannot draw, so saying one is not judged' : `the ${cases(undrawable)} holding a value it cannot draw ${undrawable === 1 ? 'was' : 'were'} said in the frame's list`;
    return `on ${cases(judged.length)}, every report was a list of sentences, none went to the console or into its box, and ${said}`;
  },
  words: (judged) => `on ${cases(judged.length)}, its description was words, the same each time, held every word the case asked for, and named its mount`,
  facts: (judged) => `on ${cases(judged.length)}, its facts were whole and stable, named channels it binds, and claimed the same capabilities without rows`,
  hover: (judged) => `on ${cases(judged.length)}, the host's hover reached the elements the case names through data-hovered, and cleared`,
  lifecycle: (judged) => `on ${cases(judged.length)}, through ${WATCHED}, it wrote only inside its <g>; an update drew what a fresh mount draws; and unmount left no node in its <g>, no listener on the page and no timer running`,
};

/** The cases a step did not judge, by why: `"a" did not draw; "b", "c" name no hover`. */
function unjudged(skipped: readonly { readonly name: string; readonly why: Skip }[]): string {
  return (['did not draw', 'stopped drawing', 'names no hover'] as const)
    .map((why) => [why, skipped.filter((one) => one.why === why).map((one) => one.name)] as const)
    .flatMap(([why, names]) => (names.length === 0 ? [] : [`${names.join(', ')} ${why === 'names no hover' && names.length > 1 ? 'name no hover' : why}`]))
    .join('; ');
}

const JUDGES: Readonly<Record<LayerConformanceStepName, (run: CaseRun) => Verdict>> = { draws, callbacks, warnings, words, facts, hover, lifecycle };

/** The step's order in a report: the cases draw, laws 1 to 5, then the mount's life. */
export const STEPS: readonly LayerConformanceStepName[] = Object.freeze(['draws', 'callbacks', 'warnings', 'words', 'facts', 'hover', 'lifecycle']);

/** One step over every case: failed when any case failed it, naming each such case and what it did. */
export function judge(step: LayerConformanceStepName, runs: readonly CaseRun[]): LayerConformanceStep {
  if (runs.length === 0) return { step, ok: step !== 'draws', detail: step === 'draws' ? 'no case was given — pass at least one case to check the adapter on' : 'no case was given — not judged' };
  const verdicts = runs.map((run) => ({ run, name: run.label, verdict: JUDGES[step](run) }));
  const failed = verdicts.flatMap(({ name, verdict }) => ('failed' in verdict ? verdict.failed.map((what) => `case ${name}: ${what.replace(/\.$/, '')}.`) : []));
  if (failed.length > 0) return { step, ok: false, detail: failed.join(' ') };
  const skipped = verdicts.flatMap(({ name, verdict }) => ('skipped' in verdict ? [{ name, why: verdict.skipped }] : []));
  const judged = verdicts.filter(({ verdict }) => !('skipped' in verdict)).map(({ run }) => run);
  if (judged.length === 0) return { step, ok: true, detail: `no case was judged: ${unjudged(skipped)} — honestly skipped` };
  const rest = skipped.length === 0 ? '' : ` (not judged: ${unjudged(skipped)})`;
  return { step, ok: true, detail: `${HELD[step](judged)}${rest}` };
}
