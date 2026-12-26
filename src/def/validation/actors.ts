import { EMISSION_KINDS } from '../../links/index.js';
import {
  ENCODING_VIEW_PREFIX,
  ANALYSIS_VIEW_PREFIX,
  ANNOTATION_VIEW_PREFIX,
  CHART_VIEW_PREFIX,
  LAYOUT_VIEW_PREFIX,
  BOOKMARK_VIEW_PREFIX,
  LINK_VIEW_PREFIX,
  PROSE_VIEW_PREFIX,
  CLEAR_ALL_VIEW_ID,
} from '../../branches/index.js';
import { NOTE_PROSE_PREFIX, DASHBOARD_PROSE_ID } from '../../prose/index.js';
import { isObject } from '../record.js';
import { isFn } from './guards.js';
import { holdsLayerMarker } from '../layerAddress.js';
import { markerRefusal } from '../layers.js';
import { isBuiltinRecord, judgeRecord, type Kinds } from '../builtinAnalyses.js';
import { validateAnalysisDef } from '../../analysis/index.js';

const ACTORS = new Set(['user', 'agent', 'system']);

// the ONE array literal of emission kinds (`../../links/types.ts`) — projected, never restated, so a new kind is declarable the day it exists
export const ENCODINGS = new Set<string>(EMISSION_KINDS);

/** The declarable emission kinds as a sentence — `"point" | "interval" | …` — for the refusals below. */
const ENCODING_WORDS = EMISSION_KINDS.map((k) => `"${k}"`).join(' | ');

/**
 * The synthetic-viewId namespaces the SESSION owns, single-sourced from
 * `src/branches/fold` (the one place the log wire is defined, so this list and
 * the fold can never drift). A host-declared view may NOT squat one: the session
 * lands its own `encoding:` / `analysis:` / `annotation:` / `chart:` / `layout:`
 * commits there, which are INERT in the fold by design (`keyOf` returns null),
 * so such a view's probes would be unfoldable, invisible to `compare`, and
 * silently skipped when a path is adopted. `bookmark:` is reserved for the older
 * reason it was: nothing lands one now (a bookmark lives beside the log, not in
 * it), but the UI still reads that shape as a bookmark. Rejected at the def
 * boundary (R12) rather than left to fail confusingly at runtime.
 */
const RESERVED_VIEW_PREFIXES = [
  ENCODING_VIEW_PREFIX,
  ANALYSIS_VIEW_PREFIX,
  ANNOTATION_VIEW_PREFIX,
  CHART_VIEW_PREFIX,
  LAYOUT_VIEW_PREFIX,
  BOOKMARK_VIEW_PREFIX,
  LINK_VIEW_PREFIX, // layer 4: `link:<edgeId>` is a keyed namespace — a view there would be read as a link-graph edit
  PROSE_VIEW_PREFIX, // the prose plane: `prose:<viewId>` carries a view's words
  NOTE_PROSE_PREFIX, // the prose plane's notes: `note:<id>` is a prose subject, never a view
] as const;

/** The reserved namespace a view id squats, or undefined when it is free to use. */
function reservedPrefix(viewId: string): string | undefined {
  return RESERVED_VIEW_PREFIXES.find((prefix) => viewId.startsWith(prefix));
}

/** True iff a value looks like an already-built `AnalysisModule` (has a `run` function). */
function isAnalysisModule(v: unknown): boolean {
  return isObject(v) && isFn(v.run) && typeof v.id === 'string' && typeof v.kind === 'string';
}

function validateActorMeta(meta: unknown, where: string, problems: string[]): void {
  if (!isObject(meta)) {
    problems.push(`${where} must be an object { actor, label?, does? }`);
    return;
  }
  if (typeof meta.actor !== 'string' || !ACTORS.has(meta.actor)) {
    problems.push(`${where}.actor must be one of user|agent|system`);
  }
  if (meta.label !== undefined && typeof meta.label !== 'string') {
    problems.push(`${where}.label, if present, must be a string`);
  }
  if (meta.does !== undefined && (typeof meta.does !== 'string' || meta.does.trim().length === 0)) {
    problems.push(`${where}.does, if present, must be a sentence: what acting on the view does`);
  }
}

export function validateActors(def: Record<string, unknown>, problems: string[], kinds: Kinds): void {
  // ── actors (required) — the ONE place a view identity is declared ──
  if (!isObject(def.actors)) {
    problems.push('actors must be an object mapping viewId -> { actor, label? }');
  } else {
    for (const [viewId, meta] of Object.entries(def.actors)) {
      // the prose plane's one non-view subject: a view named exactly `dashboard` would collide with the cockpit's own words
      if (viewId === DASHBOARD_PROSE_ID) {
        problems.push(`actors["${viewId}"]: "${DASHBOARD_PROSE_ID}" is the prose plane's name for the cockpit itself (describe with viewId "dashboard" sets the dashboard's own words) — a view may not take it`);
        continue;
      }
      // a reserved marker: `viewId~layerId` splits at the first one, so a view id wearing it would be read as a layer of another view
      if (holdsLayerMarker(viewId)) problems.push(`actors["${viewId}"]: ${markerRefusal('a view id', viewId)}`);
      const reserved = reservedPrefix(viewId);
      if (reserved !== undefined) {
        problems.push(
          `actors["${viewId}"]: a view id may not start with "${reserved}" — the session lands its own commits under that namespace, so a view there would be inert in the fold and silently skipped when a path is adopted`,
        );
      }
      // one exact id, never a prefix: the session lands the one commit of a clear of several selections under it
      if (viewId === CLEAR_ALL_VIEW_ID) {
        problems.push(`actors["${viewId}"]: the view id "${CLEAR_ALL_VIEW_ID}" is reserved — the session lands the one commit of a clear of several selections under it`);
      }
      validateActorMeta(meta, `actors["${viewId}"]`, problems);
    }
  }

  // ── analyses (optional) ──
  if (def.analyses !== undefined) {
    if (!isObject(def.analyses)) {
      problems.push('analyses, if present, must be an object mapping id -> AnalysisDef | AnalysisModule | a builtin record { builtin, ...options }');
    } else {
      for (const [id, slot] of Object.entries(def.analyses)) {
        // The KEY first, before any slot is looked at. An analysis id is the
        // name a person will look for in `why`, in the FDR ledger and in a
        // citation, and the empty string is not a name — for a module, a raw
        // def or a builtin record alike, so one sentence covers all three (and
        // the registry's key-as-id injection never sees an empty key).
        if (id.length === 0) {
          problems.push('analyses[""]: an analysis id must be a non-empty string');
          continue;
        }
        // Three forms, discriminated on shape: `run` is a module, `builtin` is
        // a record, `build` is a def — and anything else falls to L3's own
        // refusal, which names every missing piece.
        if (isAnalysisModule(slot)) continue; // built by defineAnalysis already — trusted
        if (isBuiltinRecord(slot)) {
          judgeRecord(slot, `analyses["${id}"]`, problems, kinds);
          continue;
        }
        const sub = validateAnalysisDef(slot);
        for (const p of sub) problems.push(`analyses["${id}"]: ${p}`);
      }
    }
  }

  // ── capabilities (optional) ──
  if (def.capabilities !== undefined) {
    if (!Array.isArray(def.capabilities)) {
      problems.push('capabilities, if present, must be an array of CapabilityDecl');
    } else {
      def.capabilities.forEach((cap, i) => {
        if (!isObject(cap)) {
          problems.push(`capabilities[${i}] must be an object`);
          return;
        }
        if (typeof cap.viewId !== 'string' || cap.viewId.length === 0) {
          problems.push(`capabilities[${i}].viewId must be a non-empty string`);
        }
        if (typeof cap.canProbe !== 'boolean') {
          problems.push(`capabilities[${i}].canProbe must be a boolean`);
        }
        if (cap.encodings !== undefined) {
          if (!Array.isArray(cap.encodings) || cap.encodings.some((e) => !ENCODINGS.has(e as string))) {
            problems.push(`capabilities[${i}].encodings must be an array of ${ENCODING_WORDS}`);
          }
        }
        if (cap.fields !== undefined && (!Array.isArray(cap.fields) || cap.fields.some((f) => typeof f !== 'string'))) {
          problems.push(`capabilities[${i}].fields must be an array of strings`);
        }
        if (cap.silentBecause !== undefined) {
          // WHY BOTH GUARDS: the words are ECHOED to a reader (`ViewInfo.silent.words`),
          // so a blank one would put an empty explanation on a screen; and a reason for
          // being outside the grammar, declared on a view that CAN probe, is a
          // contradiction the def should hear about at build rather than a sentence
          // nothing would ever serve.
          if (typeof cap.silentBecause !== 'string' || cap.silentBecause.trim().length === 0) {
            problems.push(`capabilities[${i}].silentBecause, if present, must be a non-empty string`);
          } else if (cap.canProbe === true) {
            problems.push(`capabilities[${i}].silentBecause explains being outside the selection grammar — it belongs beside canProbe: false, and this view declares canProbe: true`);
          }
        }
      });
    }
  }
}
