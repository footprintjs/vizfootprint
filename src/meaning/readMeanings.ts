/**
 * `readMeanings` — the one door: read the app's table as data, check it
 * against the dashboard's views, and serve it, or name every problem at once.
 * Pure: no session, no clock, no randomness, no I/O.
 */
import { quote } from '../name/quote.js';
import {
  MEANING_MAX_CHARACTERS,
  MEANINGS_MAX_ROWS,
  PHRASE_MAX_CHARACTERS,
  PHRASES_MAX,
  wordsProblem,
} from './bounds.js';
import { nearestIds } from './nearest.js';
import { kindOf, listed, readList, readRecord, UNREAD } from './readData.js';
import { serveMeanings, type ViewOffer } from './serve.js';
import type { DeclaredMeaning, MeaningsResult, ViewActs } from './types.js';

const ROW_KEYS = ['viewId', 'kind', 'means', 'phrases'] as const;

/** The views as the check reads them: each id once, its kinds once each, in the order given. */
function offersOf(views: readonly ViewActs[], problems: string[]): Map<string, ViewOffer> {
  const offers = new Map<string, ViewOffer>();
  views.forEach((view, at) => {
    if (offers.has(view.viewId)) {
      problems.push(`views[${String(at)}] repeats the view id ${quote(view.viewId)} — each view is named once`);
      return;
    }
    offers.set(view.viewId, { viewId: view.viewId, kinds: [...new Set(view.selectionKinds)], actable: view.canProbe !== false });
  });
  return offers;
}

/** A field that must be text: the text, or `undefined` with the problem pushed. */
function textField(fields: ReadonlyMap<string, unknown>, key: string, at: string, missing: string, problems: string[]): string | undefined {
  if (!fields.has(key)) {
    problems.push(`${at}.${key} is missing — ${missing}`);
    return undefined;
  }
  const value = fields.get(key);
  // A getter was refused where it was read: it is not named again here.
  if (value === UNREAD) return undefined;
  if (typeof value === 'string') return value;
  problems.push(`${at}.${key} is not text (it is ${kindOf(value)})`);
  return undefined;
}

/** A row's phrases: trimmed and frozen, `undefined` when absent, or `null` with the problems pushed. */
function phrasesOf(value: unknown, at: string, problems: string[]): readonly string[] | null {
  const before = problems.length;
  const path = `${at}.phrases`;
  const items = readList(value, PHRASES_MAX, { subject: path, path, one: 'phrase', many: 'phrases' }, problems) ?? [];
  const seen = new Map<string, number>();
  for (const { index, value: phrase } of items) {
    const here = `${path}[${String(index)}]`;
    if (typeof phrase !== 'string') {
      problems.push(`${here} is not text (it is ${kindOf(phrase)})`);
      continue;
    }
    const problem = wordsProblem(phrase, PHRASE_MAX_CHARACTERS);
    if (problem !== undefined) {
      problems.push(`${here} ${problem}`);
      continue;
    }
    const trimmed = phrase.trim();
    const first = seen.get(trimmed);
    if (first !== undefined) problems.push(`${here} repeats ${path}[${String(first)}] — each phrase is written once`);
    else seen.set(trimmed, index);
  }
  return problems.length === before ? Object.freeze([...seen.keys()]) : null;
}

/**
 * Read the app's meaning table against the dashboard's views. `table` is a
 * list of `{ viewId, kind, means, phrases? }` rows; `views` is what the
 * dashboard offers (`overview().views` fits). Answers the served table, or
 * every problem, each a sentence that names the row. Nothing is served from a
 * table with a problem.
 */
export function readMeanings(table: unknown, views: readonly ViewActs[]): MeaningsResult {
  const problems: string[] = [];
  const offers = offersOf(views, problems);
  const ids = [...offers.keys()];
  const rows = readList(table, MEANINGS_MAX_ROWS, { subject: 'the table', path: 'table', one: 'row', many: 'rows' }, problems) ?? [];
  /** viewId → kind → the first row that names it. */
  const firstRows = new Map<string, Map<string, string>>();
  /** viewId → kind → the served row. */
  const declared = new Map<string, Map<string, DeclaredMeaning>>();

  for (const { index, value } of rows) {
    const at = `table[${String(index)}]`;
    const before = problems.length;
    const fields = readRecord(value, ROW_KEYS, at, problems);
    if (fields === undefined) continue;
    const viewId = textField(fields, 'viewId', at, 'a row names the view it is about', problems);
    const kind = textField(fields, 'kind', at, 'a row names the kind of act it gives a meaning', problems);
    const means = textField(fields, 'means', at, 'a row says what the act does to the data', problems);
    if (means !== undefined) {
      const problem = wordsProblem(means, MEANING_MAX_CHARACTERS);
      if (problem !== undefined) problems.push(`${at}.means ${problem}`);
    }
    const written = fields.get('phrases');
    const phrases = written === undefined ? undefined : written === UNREAD ? null : phrasesOf(written, at, problems);

    const offer = viewId === undefined ? undefined : offers.get(viewId);
    if (viewId !== undefined && offer === undefined) {
      const near = nearestIds(viewId, ids);
      problems.push(
        `${at} names the view ${quote(viewId)}, which the dashboard does not have — ${near.length > 0 ? `nearest: ${listed(near.map((id) => quote(id)))}` : 'no view id is close to it'}`,
      );
    } else if (offer !== undefined && !offer.actable) {
      problems.push(`${at} is about the view ${quote(offer.viewId)}, which cannot be acted on (canProbe is false) — no act on it has a meaning to declare`);
    } else if (offer !== undefined && kind !== undefined && !offer.kinds.includes(kind)) {
      const kinds = offer.kinds.length > 0 ? `declares only ${listed(offer.kinds.map((k) => quote(k)))}` : 'declares no kind of act';
      problems.push(`${at} gives ${quote(kind)} a meaning on ${quote(offer.viewId)}, which ${kinds}`);
    } else if (offer !== undefined && kind !== undefined) {
      // A row with a problem still takes its place, so a later row for the same act is named as a repeat.
      const places = firstRows.get(offer.viewId) ?? new Map<string, string>();
      firstRows.set(offer.viewId, places);
      const earlier = places.get(kind);
      if (earlier !== undefined) {
        problems.push(`${at} repeats ${quote(kind)} on ${quote(offer.viewId)}, which ${earlier} already gives a meaning — one row per view and kind`);
      } else {
        places.set(kind, at);
        // Served only when this row has no problem: then `means` is text and `phrases` is absent or read.
        if (problems.length === before) {
          const ofView = declared.get(offer.viewId) ?? new Map<string, DeclaredMeaning>();
          declared.set(offer.viewId, ofView);
          ofView.set(kind, Object.freeze({ viewId: offer.viewId, kind, means: means!.trim(), ...(phrases ? { phrases } : {}), from: 'app' as const }));
        }
      }
    }
  }

  if (problems.length > 0) return Object.freeze({ ok: false as const, problems: Object.freeze(problems) });
  return Object.freeze({ ok: true as const, meanings: serveMeanings([...offers.values()], declared) });
}
