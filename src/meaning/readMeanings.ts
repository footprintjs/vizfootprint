/**
 * `readMeanings` — the one door: read the app's table and the dashboard's
 * views as data, check the one against the other, and serve the table, or
 * name its problems. Pure: no session, no clock, no randomness, no I/O.
 *
 * Bounded by construction: at most `MEANINGS_MAX_ROWS` rows are read, each
 * view and each kind once; a kind is found in a set; a sentence names at most
 * five items; the nearest-id hint is worked out for the first `HINTED_ROWS`
 * unknown-view rows only, each one bounded comparison (`./nearest.ts`) for
 * each view. The work is linear in the size of the table and the views.
 */
import { quote } from '../name/quote.js';
import {
  MEANING_MAX_CHARACTERS,
  MEANINGS_MAX_ROWS,
  PHRASE_MAX_CHARACTERS,
  PHRASES_MAX,
  wordsProblem,
} from './bounds.js';
import { candidatesOf, HINTED_ROWS, nearestIds, type Candidate, type Steps } from './nearest.js';
import { Problems } from './problems.js';
import { kindOf, listed, quoted, readFields, readList, UNREAD, type ListWords } from './readData.js';
import { serveMeanings, type ViewOffer } from './serve.js';
import type { DeclaredMeaning, MeaningsResult, ViewActs } from './types.js';

const ROW_KEYS = ['viewId', 'kind', 'means', 'phrases'] as const;
/** The only keys of a view that are read; every other key (a `ViewInfo` has many) is never asked for. */
const VIEW_KEYS = ['viewId', 'selectionKinds', 'canProbe'] as const;

/** A field that must be text: the text, or `undefined` with the problem added. */
function textField(fields: ReadonlyMap<string, unknown>, key: string, at: string, missing: string, problems: Problems): string | undefined {
  if (!fields.has(key)) {
    problems.add(`${at}.${key} is missing — ${missing}`);
    return undefined;
  }
  const value = fields.get(key);
  // A getter was refused where it was read: it is not named again here.
  if (value === UNREAD) return undefined;
  if (typeof value === 'string') return value;
  problems.add(`${at}.${key} is not text (it is ${kindOf(value)})`);
  return undefined;
}

/**
 * A list of text, each written once: what could be read, in order (each text
 * with the index it was first written at), with each problem added. Words a
 * person reads (`words` given) must pass that rule and are compared trimmed;
 * names (no `words`) are compared exactly.
 */
function textsOf(value: unknown, max: number, list: ListWords, problems: Problems, words?: (text: string) => string | undefined): Map<string, number> {
  const texts = new Map<string, number>();
  for (const { index, value: text } of readList(value, max, list, problems) ?? []) {
    const here = `${list.path}[${String(index)}]`;
    if (typeof text !== 'string') {
      problems.add(`${here} is not text (it is ${kindOf(text)})`);
      continue;
    }
    const problem = words?.(text);
    if (problem !== undefined) {
      problems.add(`${here} ${problem}`);
      continue;
    }
    const key = words === undefined ? text : text.trim();
    const first = texts.get(key);
    if (first !== undefined) problems.add(`${here} repeats ${list.path}[${String(first)}] — each ${list.one} is written once`);
    else texts.set(key, index);
  }
  return texts;
}

/** A view as the rows are judged against it; `broken`: it has a problem of its own, so no row is judged against it. */
interface ViewState {
  readonly offer: ViewOffer;
  readonly kinds: ReadonlySet<string>;
  readonly broken: boolean;
}

/** The views, read as data: each id once, in the order given. */
function viewsOf(views: unknown, problems: Problems): Map<string, ViewState> {
  const states = new Map<string, ViewState>();
  const items = readList(views, Infinity, { subject: 'views', path: 'views', one: 'view', many: 'views' }, problems) ?? [];
  for (const { index, value } of items) {
    const at = `views[${String(index)}]`;
    const before = problems.count;
    const fields = readFields(value, VIEW_KEYS, 'ignore', at, problems);
    if (fields === undefined) continue;
    const viewId = textField(fields, 'viewId', at, 'a view names its id', problems);
    const written = fields.get('selectionKinds');
    let kinds: string[] = [];
    if (written === undefined) problems.add(`${at}.selectionKinds is missing — a view lists the kinds of act it can make`);
    else if (written !== UNREAD) {
      const path = `${at}.selectionKinds`;
      kinds = [...textsOf(written, Infinity, { subject: path, path, one: 'kind', many: 'kinds' }, problems).keys()];
    }
    const canProbe = fields.get('canProbe');
    if (canProbe !== undefined && canProbe !== UNREAD && typeof canProbe !== 'boolean') problems.add(`${at}.canProbe is not true or false (it is ${kindOf(canProbe)})`);
    if (viewId === undefined) continue;
    if (states.has(viewId)) {
      problems.add(`${at} repeats the view id ${quote(viewId)} — each view is named once`);
      continue;
    }
    states.set(viewId, { offer: { viewId, kinds, actable: canProbe !== false }, kinds: new Set(kinds), broken: problems.count !== before });
  }
  return states;
}

/** A row's phrases: trimmed and frozen, or `null` when one has a problem (added). */
function phrasesOf(value: unknown, at: string, problems: Problems): readonly string[] | null {
  const before = problems.count;
  const path = `${at}.phrases`;
  const texts = textsOf(value, PHRASES_MAX, { subject: path, path, one: 'phrase', many: 'phrases' }, problems, (text) => wordsProblem(text, PHRASE_MAX_CHARACTERS));
  return problems.count === before ? Object.freeze([...texts.keys()]) : null;
}

/**
 * Read the app's meaning table against the dashboard's views. `table` is a
 * list of `{ viewId, kind, means, phrases? }` rows; `views` is what the
 * dashboard offers (`overview().views` fits). Answers the served table, or
 * every problem, each a sentence that names the row. Nothing is served from a
 * table with a problem.
 */
export function readMeanings(table: unknown, views: readonly ViewActs[]): MeaningsResult {
  return checkMeanings(table, views);
}

/** {@link readMeanings}, with a counter a test hands in to count the hint's steps. Not on the door. */
export function checkMeanings(table: unknown, views: unknown, steps?: Steps): MeaningsResult {
  const problems = new Problems();
  const states = viewsOf(views, problems);
  /** The view ids a hint may name, prepared once, when the first unknown view is met. */
  let candidates: Candidate[] | undefined;
  let hinted = 0;
  const rows = readList(table, MEANINGS_MAX_ROWS, { subject: 'the table', path: 'table', one: 'row', many: 'rows' }, problems) ?? [];
  /** viewId → kind → the first row that names it. */
  const firstRows = new Map<string, Map<string, string>>();
  /** viewId → kind → the served row. */
  const declared = new Map<string, Map<string, DeclaredMeaning>>();

  for (const { index, value } of rows) {
    const at = `table[${String(index)}]`;
    const before = problems.count;
    const fields = readFields(value, ROW_KEYS, { noun: 'row' }, at, problems);
    if (fields === undefined) continue;
    const viewId = textField(fields, 'viewId', at, 'a row names the view it is about', problems);
    const kind = textField(fields, 'kind', at, 'a row names the kind of act it gives a meaning', problems);
    const means = textField(fields, 'means', at, 'a row says what the act does to the data', problems);
    if (means !== undefined) {
      const problem = wordsProblem(means, MEANING_MAX_CHARACTERS);
      if (problem !== undefined) problems.add(`${at}.means ${problem}`);
    }
    const written = fields.get('phrases');
    const phrases = written === undefined ? undefined : written === UNREAD ? null : phrasesOf(written, at, problems);

    const state = viewId === undefined ? undefined : states.get(viewId);
    if (viewId !== undefined && state === undefined) {
      let hint = '';
      if (hinted < HINTED_ROWS) {
        hinted++;
        candidates ??= candidatesOf([...states.keys()]);
        const near = nearestIds(viewId, candidates, steps);
        hint = near.length > 0 ? ` — nearest: ${listed(near, quoted)}` : ' — no view id is close to it';
      }
      problems.add(`${at} names the view ${quote(viewId)}, which the dashboard does not have${hint}`);
    } else if (state === undefined || state.broken) {
      // No view to judge the row against, or a view with a problem of its own (named where the views are read).
    } else if (!state.offer.actable) {
      problems.add(`${at} is about the view ${quote(state.offer.viewId)}, which cannot be acted on (canProbe is false) — no act on it has a meaning to declare`);
    } else if (kind !== undefined && !state.kinds.has(kind)) {
      const kinds = state.offer.kinds.length > 0 ? `declares only ${listed(state.offer.kinds, quoted)}` : 'declares no kind of act';
      problems.add(`${at} gives ${quote(kind)} a meaning on ${quote(state.offer.viewId)}, which ${kinds}`);
    } else if (kind !== undefined) {
      // A row with a problem still takes its place, so a later row for the same act is named as a repeat.
      const places = firstRows.get(state.offer.viewId) ?? new Map<string, string>();
      firstRows.set(state.offer.viewId, places);
      const earlier = places.get(kind);
      if (earlier !== undefined) {
        problems.add(`${at} repeats ${quote(kind)} on ${quote(state.offer.viewId)}, which ${earlier} already gives a meaning — one row per view and kind`);
      } else {
        places.set(kind, at);
        // Served only when this row has no problem: then `means` is text and `phrases` is absent or read.
        if (problems.count === before) {
          const ofView = declared.get(state.offer.viewId) ?? new Map<string, DeclaredMeaning>();
          declared.set(state.offer.viewId, ofView);
          ofView.set(kind, Object.freeze({ viewId: state.offer.viewId, kind, means: means!.trim(), ...(phrases ? { phrases } : {}), from: 'app' as const }));
        }
      }
    }
  }

  if (problems.count > 0) return Object.freeze({ ok: false as const, problems: problems.sentences() });
  return Object.freeze({ ok: true as const, meanings: serveMeanings([...states.values()].map((state) => state.offer), declared) });
}
