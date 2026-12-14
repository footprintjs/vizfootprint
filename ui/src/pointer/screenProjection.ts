/** Keep the model's evidence separate from identities and placement held by the browser. */
import {
  MAX_BARS, MAX_SCREEN_ROWS,
  type BarFrame, type BarScreen, type MarkFrame, type MarkScreen, type ScreenBar, type ScreenMark,
} from '../contract/locate.js';
import type { ScreenAxis } from './screenFields.js';

export const MAX_BYTES = 4096;
export const fail = (reason: string) => ({ ok: false as const, reason });
export const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

export interface Page {
  readonly chart: string;
  readonly offset: number;
  readonly limit: number;
  readonly after?: string;
}
export interface Binding {
  readonly viewId: string;
  readonly field: string;
  readonly title: string;
  readonly unit: string;
  readonly axis: ScreenAxis;
  suspended?: boolean;
  handed?: boolean;
  readonly readers: Set<() => BarFrame | MarkFrame | undefined>;
  readonly screen: BarScreen & MarkScreen;
}

export type CueFrame = BarFrame | { readonly element: Element };
interface Target {
  readonly viewId: string;
  readonly field: string;
  readonly frame: CueFrame;
  readonly label: string;
  readonly measure: number;
  readonly unit: string;
}

export function available(element: Element) {
  if (!element.isConnected || element.ownerDocument !== document) return false;
  if (element.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) return false;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

/** Both bar and mark ports accept host-provided rows. Check even the
 * off-page labels, because the locator searches the entire chart. */
export function invalidRows(rows: readonly ScreenBar[]) {
  const labels = new Set<string>();
  for (const { label, measure, outline } of rows) {
    if (!text(label) || !Number.isFinite(measure) || !['none', 'selected', 'excluded'].includes(outline)) return 'unsupported';
    if (labels.has(label)) return 'ambiguous';
    labels.add(label);
  }
  return undefined;
}

function validateElements(root: Element, marks: readonly ScreenMark[]) {
  const keys = new Set<string>();
  const elements = new Set<Element>();
  for (const { key, element } of marks) {
    if (!text(key)) return 'unsupported';
    if (keys.has(key) || elements.has(element)) return 'ambiguous';
    if (root === element || !root.contains(element) || !available(element)) return 'unavailable';
    keys.add(key);
    elements.add(element);
  }
  return undefined;
}

/** Only the named view is opened on a paged read. Recheck it in exactly that scope at landing. */
export function project(bindings: Map<string, Binding>, snapshot: string, page: Page | undefined, current: () => boolean) {
  const charts = [];
  const marks = [];
  const chartTokens = new Map<string, string>();
  const targets = new Map<string, Target>();
  const identity: (Element | string)[] = [];
  let ordinal = 0;
  for (const binding of bindings.values()) {
    const chart = 'c' + (++ordinal);
    if (binding.suspended) continue;
    if (page && chart !== page.chart) continue;
    // A host reader for a previous chart can retire the grant or replace the binding.
    if (!current() || binding.readers.size !== 1) return fail('unavailable');
    const frame = binding.readers.values().next().value!();
    if (!frame || !available(frame.element)) return fail('unavailable');
    const { omitted, element } = frame;
    if (!Number.isSafeInteger(omitted) || omitted < 0) return fail('unsupported');
    const nativeBar = 'bars' in frame;
    if (nativeBar && (frame.viewId !== binding.viewId || frame.field !== binding.field)) return fail('unavailable');
    const raw = nativeBar ? frame.bars : frame.marks;
    if (typeof raw === 'string') return fail(raw);
    const { title, unit } = binding;
    if (raw.length > MAX_SCREEN_ROWS || title.length > MAX_BYTES || unit.length > MAX_BYTES) return fail('context_too_large');
    // Keep only the exact public values checked here, even for an adapter with getters.
    const rows = raw.map(row => {
      const { label, measure, outline } = row;
      if (nativeBar) return { label, measure, outline };
      const { key, element } = row as ScreenMark;
      return { label, measure, outline, key, element };
    });
    const invalid = invalidRows(rows);
    if (invalid) return fail(invalid);
    const start = page?.offset ?? 0;
    if (start > rows.length) return fail('bad_arguments');
    const end = page ? Math.min(rows.length, start + page.limit) : rows.length;
    if (marks.length + end - start > MAX_BARS) return fail('context_too_large');
    if (!nativeBar) {
      const reason = validateElements(element, rows as readonly ScreenMark[]);
      if (reason) return fail(reason);
    }
    identity.push(element);
    // A page can be compared only while the entire bounded picture stays equal.
    // Keep references locally. Nothing outside this page is serialized.
    if (page) {
      identity.push(String(omitted));
      for (const row of rows) identity.push(row.label, String(row.measure), row.outline);
      if (!nativeBar) for (const row of rows as readonly ScreenMark[]) identity.push(row.key, row.element);
    }
    chartTokens.set(binding.viewId, chart);
    charts.push({ chart, title, unit, ...binding.axis, omitted, ...(page && { offset: start, total: rows.length, nextOffset: end < rows.length ? end : null }) });
    for (let i = start; i < end; i++) {
      const row = rows[i]!;
      const { label, measure, outline } = row;
      if (label.length > MAX_BYTES) return fail('context_too_large');
      const mark: string = snapshot.slice(0, 12) + '-' + (marks.length + 1);
      marks.push({ mark, chart, label, measure, outline });
      const targetData = { viewId: binding.viewId, field: binding.field, label, measure, unit };
      if (nativeBar) targets.set(mark, { frame, ...targetData });
      else {
        const { element: target, key } = row as ScreenMark;
        if (!page) identity.push(key, target);
        targets.set(mark, { frame: { element: target }, ...targetData });
      }
    }
  }
  if (!charts.length) return fail('bad_arguments');
  const answer = { ok: true as const, snapshot, charts, marks };
  const json = JSON.stringify(answer);
  if (new TextEncoder().encode(json).length > MAX_BYTES) return fail('context_too_large');
  return { ok: true as const, answer, json, targets, identity, chartTokens };
}

export interface Snapshot {
  readonly token: string;
  readonly revision: string;
  readonly json: string;
  readonly identity: (Element | string)[];
  readonly page?: Page;
  /** Present only while the guided point owns this snapshot. */
  inFlight?: () => boolean;
  dwelling?: boolean;
}

export type Picture = ReturnType<typeof project>;
export function sameMarks(saved: Snapshot, picture: Extract<Picture, { ok: true }>) {
  return picture.identity.length === saved.identity.length && picture.identity.every((value, i) => value === saved.identity[i]);
}

export function matches(saved: Snapshot, picture: Picture): picture is Extract<Picture, { ok: true }> {
  return picture.ok && picture.json === saved.json && sameMarks(saved, picture);
}
