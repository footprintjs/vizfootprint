/**
 * THE FOUR RULES. Each function here judges one column from what was read out of real worlds;
 * none reads a source file. `README.md` repeats the rules for people.
 */
import { AGENT_ONLY, compareRecords, masked } from './compare.js';
import type { Screen } from './screen.js';
import type { ActsPage, ToolResult, World } from './world.js';

export type Answer = 'yes' | 'no';
export interface Measured {
  readonly is: Answer;
  readonly evidence: string;
}

// ── the record every session keeps, and the journal a host may open ────────────

export interface RecordNow {
  readonly commits: readonly string[];
  readonly bookmarks: readonly string[];
  readonly saved: readonly string[];
  readonly events: readonly string[];
  readonly gaps: readonly string[];
  readonly journal: readonly string[];
}

const lines = (list: readonly unknown[]): string[] => list.map((entry) => JSON.stringify(entry));

export async function recordNow(world: World): Promise<RecordNow> {
  const overview = (await world.session.overview()) as unknown as { paths: { events: readonly unknown[] } };
  const journal: unknown[] = [];
  for (let i = 0; i < world.journal.length; i++) journal.push(world.journal.at(i));
  return {
    commits: lines(world.session.commits('anywhere')),
    bookmarks: lines(world.session.bookmarks()),
    saved: lines(world.session.saved()),
    events: lines(overview.paths.events),
    gaps: lines(world.session.gaps()),
    journal: lines(journal),
  };
}

/** What `after` holds that `before` did not, as parsed entries. An edited entry counts as new. */
function added(before: readonly string[], after: readonly string[]): Record<string, unknown>[] {
  const left = [...before];
  const out: Record<string, unknown>[] = [];
  for (const line of after) {
    const at = left.indexOf(line);
    if (at >= 0) left.splice(at, 1);
    else out.push(JSON.parse(line) as Record<string, unknown>);
  }
  return out;
}

export const unique = (list: readonly string[]): string[] => [...new Set(list)];

/**
 * The reason the agent's calls are handed, so that they leave the person's record: the one on the last commit the
 * gesture added, none when the person gave none, or one of the agent's own when the gesture added no commit.
 */
export function reasonOf(before: RecordNow, after: RecordNow): string | undefined {
  const last = added(before.commits, after.commits).at(-1);
  return last === undefined ? 'worth a second look' : (last['cause'] as { intent?: string } | undefined)?.intent;
}
/** Everything the record every session keeps gained between two readings, as one text. */
export const gained = (before: RecordNow, after: RecordNow): string =>
  JSON.stringify([added(before.commits, after.commits), added(before.bookmarks, after.bookmarks), added(before.saved, after.saved), added(before.events, after.events)]);
/** The kinds of act the opt-in journal gained between two readings. */
export const journalKinds = (before: RecordNow, after: RecordNow): string[] => unique(added(before.journal, after.journal).map((act) => String(act['kind'])));

/**
 * WHO ACTED, as the entries a gesture or a call added to the record every session keeps name it:
 * a commit's `cause.requestedBy`, a bookmark's or a saved selection's `editedBy` (or `by`) and a
 * path event's `by` (or `actor`). The opt-in journal is not read: a host has to open it, and
 * the table measures what a host gets by default. An entry that names nobody adds nothing here.
 * A commit `except` picks out is not read (see `approvedByPerson`).
 */
export function actorsNamed(before: RecordNow, after: RecordNow, except: (commit: Record<string, unknown>) => boolean = () => false): string[] {
  const named = [
    ...added(before.commits, after.commits).filter((c) => !except(c)).map((c) => (c['cause'] as { requestedBy?: unknown } | undefined)?.requestedBy),
    ...[...added(before.bookmarks, after.bookmarks), ...added(before.saved, after.saved)].map((e) => e['editedBy'] ?? e['by']),
    ...added(before.events, after.events).map((e) => e['by'] ?? e['actor']),
  ];
  return unique(named.filter((who): who is string => typeof who === 'string'));
}

/**
 * A PERSON'S YES on an act someone else asked for: the commit names both, who asked in its
 * `cause` and the person in `approval.by`. That commit names the person, and the one who asked
 * is on it on purpose, so it is not "an entry that names anyone else".
 */
const approvedByPerson = (commit: Record<string, unknown>): boolean => (commit['approval'] as { by?: unknown } | undefined)?.by === 'user';
/**
 * A PERSON'S NO on such an act: no commit, and one `declined` row in the gap ledger every session
 * keeps, whose sentence says who declined and quotes the reason when one was given.
 */
const declinedByPerson = (gap: Record<string, unknown>): boolean => gap['code'] === 'declined' && String(gap['detail']).startsWith('declined by user');
const quotesReason = (gap: Record<string, unknown>): boolean => /: ".+"$/s.test(String(gap['detail']));

/**
 * RECORDED. Judged on the record EVERY session keeps with no host opt-in: the commit log, the
 * bookmark store, the saved-selection store, the path events and, for a person's no on an
 * agent's act, the `declined` rows of the gap ledger. `yes` when the gesture added
 * an entry there that names the person (and no entry it added names anyone else), and that
 * keeps the reason whenever the door was handed one. A commit the person approved names the
 * person as its approver beside who asked. What the opt-in ordered journal holds is said in the evidence and does not change the
 * answer: a host has to open that journal, and the promise is about every session. A row may
 * name facts the entry must hold (`records`), for a gesture the library reads as another one.
 * `agentReasonLost` is true when the agent's tool call for the same act was handed a reason and
 * the agent's session kept it nowhere: the door takes a reason, so the record has to hold it.
 */
export function judgeRecorded(before: RecordNow, after: RecordNow, givesReason: boolean, records: readonly string[], agentReasonLost: boolean): Measured {
  const said: string[] = [];
  let who = false;
  let why = false;
  const commits = added(before.commits, after.commits);
  if (commits.length > 0) {
    const causes = commits.map((c) => c['cause'] as { requestedBy?: string; intent?: string });
    const by = unique(causes.map((c) => String(c.requestedBy)));
    const reasons = causes.filter((c) => typeof c.intent === 'string' && c.intent.length > 0).length;
    const approved = commits.filter(approvedByPerson).length;
    who ||= by.includes('user') || approved > 0;
    why ||= reasons > 0;
    const yesOf = approved === 0 ? '' : approved === commits.length ? ', approved by user' : ', some approved by user';
    said.push(`${String(commits.length)} commit${commits.length > 1 ? 's' : ''} by ${by.join('+')}${yesOf}, ${reasons === commits.length ? 'with the reason' : reasons === 0 ? 'no reason' : 'some with the reason'}`);
  }
  for (const [store, entries] of [['bookmark store', added(before.bookmarks, after.bookmarks)], ['saved-selection store', added(before.saved, after.saved)]] as const) {
    if (entries.length === 0) continue;
    const by = unique(entries.map((e) => String(e['editedBy'] ?? e['by'])));
    who ||= by.includes('user');
    said.push(`${store}: ${String(entries.length)} entry by ${by.join('+')}, no reason`);
  }
  for (const [store, was, now] of [['bookmark store', before.bookmarks, after.bookmarks], ['saved-selection store', before.saved, after.saved]] as const) {
    if (now.length < was.length) said.push(`${store}: ${String(was.length - now.length)} entry gone, and nothing says who took it`);
  }
  // a commit moves its path forward, and the path event that says so is that commit's own bookkeeping
  const events = commits.length > 0 ? [] : added(before.events, after.events);
  if (events.length > 0) {
    const named = events.some((e) => 'by' in e || 'actor' in e);
    who ||= named;
    said.push(`path event ${unique(events.map((e) => String(e['type']))).join('+')}, ${named ? 'with who' : 'no who'}, no reason`);
  }
  const gaps = added(before.gaps, after.gaps);
  const declined = gaps.filter(declinedByPerson);
  who ||= declined.length > 0;
  why ||= declined.some(quotesReason);
  const noOf = declined.length === 0 ? '' : `, by user, ${declined.every(quotesReason) ? 'with the reason' : 'no reason'}`;
  if (gaps.length > 0) said.push(`gap ${unique(gaps.map((g) => String(g['code']))).join('+')}${noOf}`);
  const kept = commits.length > 0 || declined.length > 0 || said.some((s) => s.startsWith('bookmark store') || s.startsWith('saved-selection store') || s.startsWith('path event'));
  if (!kept && gaps.length === 0) said.push('nothing in the log, the stores or the path events');
  const entries = gained(before, after) + JSON.stringify(declined);
  const absent = kept ? records.filter((fact) => !entries.includes(fact)) : [];
  if (absent.length > 0) said.push(`the entry does not hold: ${absent.join(', ')}`);
  if (agentReasonLost) said.push("the reason an agent's call gives is not kept");
  const journal = added(before.journal, after.journal);
  const journalWho = unique(journal.map((j) => String(j['by'])));
  const onlyThere = kept && !who && journalWho.includes('user') ? ', the only record that names who acted: a host opens it with openOrderedHistory' : '';
  said.push(journal.length === 0 ? 'opt-in journal: nothing' : `opt-in journal: ${unique(journal.map((j) => String(j['kind']))).join('+')} by ${journalWho.join('+')}${onlyThere}`);
  const others = actorsNamed(before, after, approvedByPerson).filter((name) => name !== 'user');
  if (others.length > 0) said.splice(said.length - 1, 0, `an entry names ${others.join('+')}, not the person`);
  const yes = kept && who && others.length === 0 && (!givesReason || why) && absent.length === 0 && !agentReasonLost;
  return { is: yes ? 'yes' : 'no', evidence: said.join('; ') };
}

/** Who made a chart's reaching clause, when, and in which commit: they change with every act, and they are not what the clause does to the chart. */
const WHO_KEYS = new Set(['requestedBy', 'computedBy', 'by', 'editedBy', 'authoredBy', 'author', 'commitId', 'asOf']);
const ISO_TIME = /^\d{4}-\d\d-\d\dT/;
const withoutWho = (key: string, inner: unknown): unknown => (WHO_KEYS.has(key) || (typeof inner === 'string' && ISO_TIME.test(inner)) ? undefined : inner);

// ── what an agent is told ───────────────────────────────────────────────────────

/** The parts of a `since` answer that carry news. The rest is its envelope. */
const ENVELOPE = new Set(['ok', 'asOf', 'basis', 'since', 'omitted', 'parts']);

export interface Reach {
  readonly viewId: string;
  /** What every clause now reaching the chart does to it, joined: `filter+highlight`; `cleared` when none reaches it now. */
  readonly response: string;
  /** Each source whose clause into the chart changed, with the response its clause now has there (`cleared` when it no longer reaches it). */
  readonly sources: readonly { readonly from: string; readonly response: string }[];
  /**
   * For a chart a filter now reaches: the rows its own window keeps (`viewQuery({ viewId }).count`
   * in the person's world after the gesture), or `null` when the window refuses (then no count is
   * owed). Absent for a chart no filter reaches: there is no count to read.
   */
  readonly rowCount?: number | null;
  /**
   * For a chart a filter now reaches whose own window marks its rows as not the rows this
   * position saw (`viewQuery({ viewId }).notJudged`, the data replaced since): the tables it lists.
   * Then no count is owed: the agent must read none for the chart, and the `time` it holds must
   * name each of those tables in `notJudged`.
   */
  readonly notJudged?: readonly string[];
}

/** Per chart, per source: the clauses that source's selection sends the chart now, without who made them or when. */
export type ClausesBySource = Record<string, ReadonlyMap<string, string>>;

export function clausesByView(world: World): ClausesBySource {
  const out: ClausesBySource = {};
  for (const view of world.store.getState().views) {
    const bySource = new Map<string, unknown[]>();
    for (const clause of world.session.clausesFor(view.viewId)) bySource.set(clause.from, [...(bySource.get(clause.from) ?? []), clause]);
    out[view.viewId] = new Map([...bySource].map(([from, clauses]) => [from, JSON.stringify(clauses, withoutWho)] as const));
  }
  return out;
}

/** The charts whose reaching clauses changed, with what each now does and which sources changed it. A chart that only lost a clause answers `cleared`. */
export function linkedCharts(world: World, before: ClausesBySource, after: ClausesBySource, own: readonly string[]): Reach[] {
  const responseOf = (viewId: string, from?: string): string =>
    unique(world.session.clausesFor(viewId).filter((clause) => from === undefined || clause.from === from).map((clause) => String(clause.response))).join('+') || 'cleared';
  return Object.keys(after)
    .filter((viewId) => !own.includes(viewId))
    .map((viewId) => {
      const was = before[viewId] ?? new Map<string, string>();
      const now = after[viewId]!;
      const changed = unique([...was.keys(), ...now.keys()]).filter((from) => was.get(from) !== now.get(from));
      return { viewId, response: responseOf(viewId), sources: changed.map((from) => ({ from, response: responseOf(viewId, from) })) };
    })
    .filter((reach) => reach.sources.length > 0);
}

/** A selection row as a port said it, and the list it sits in (`activeSelections` or `clearedSelections`). */
export interface SelectionRow {
  readonly row: Readonly<Record<string, unknown>>;
  readonly list: string;
}

/**
 * The selection rows a port's news carries, by source: the newest row for each `viewId` under an
 * `activeSelections` or `clearedSelections` list, at any depth of what the port said (a later row
 * for the same source replaces an earlier one). These are the rows that can name a linked chart:
 * a row's `reaches` (with the response the link sends) and a cleared row's `released`.
 */
export function selectionRows(news: unknown): ReadonlyMap<string, SelectionRow> {
  const rows = new Map<string, SelectionRow>();
  const walk = (value: unknown, list: string | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item, list);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const record = value as Record<string, unknown>;
    if (list !== undefined && typeof record['viewId'] === 'string') rows.set(record['viewId'], { row: record, list });
    for (const [key, inner] of Object.entries(record)) walk(inner, key === 'activeSelections' || key === 'clearedSelections' ? key : undefined);
  };
  walk(news, undefined);
  return rows;
}

/**
 * What the agent can read about each source: its newest row in the news; or, for a source the
 * news has no row for although the list its row stood in moved (a seek, an undo or a path move
 * took the selection away, so the agent sees the row gone), the row it held before the gesture
 * (`since` is asked of that answer, and the agent holds it). That held row's `reaches` names the
 * charts the selection no longer reaches.
 */
export interface Readable {
  readonly now: ReadonlyMap<string, SelectionRow>;
  readonly gone: ReadonlyMap<string, SelectionRow>;
}

export function readable(now: ReadonlyMap<string, SelectionRow>, held: ReadonlyMap<string, SelectionRow>, moved: readonly string[]): Readable {
  return { now, gone: new Map([...held].filter(([from, { list }]) => !now.has(from) && moved.includes(list))) };
}

const listed = (row: Readonly<Record<string, unknown>>, key: string): readonly unknown[] => (Array.isArray(row[key]) ? (row[key] as readonly unknown[]) : []);
const reachesTo = (row: Readonly<Record<string, unknown>>, viewId: string, response?: string): boolean =>
  listed(row, 'reaches').some((entry) => typeof entry === 'object' && entry !== null && (entry as { view?: unknown }).view === viewId && (response === undefined || (entry as { response?: unknown }).response === response));

/**
 * A linked chart is named when, for EVERY source whose clause into it changed, that source's own
 * newest row names it: in `reaches` with the response that source's clause now has there, or, when
 * the clause no longer reaches the chart, in `released` (a cleared row), or in the `reaches` of the
 * row the agent held when that row is now gone (`Readable.gone`). Another source's row naming the
 * chart does not count: it says what that other selection sends, not what this gesture changed.
 */
const unnamedSources = (rows: Readable, reach: Reach): readonly string[] =>
  reach.sources
    .filter(({ from, response }) => {
      const now = rows.now.get(from);
      if (now === undefined) return !(response === 'cleared' && rows.gone.has(from) && reachesTo(rows.gone.get(from)!.row, reach.viewId));
      if (response === 'cleared') return !listed(now.row, 'released').includes(reach.viewId);
      return !response.split('+').every((r) => reachesTo(now.row, reach.viewId, r));
    })
    .map(({ from, response }) => `${from}: ${response}${rows.now.has(from) ? '' : rows.gone.has(from) ? ', its row gone and the held row does not list it' : ', no row'}`);
const namedIn = (rows: Readable, reach: Reach): boolean => unnamedSources(rows, reach).length === 0;
const viaHeld = (rows: Readable, linked: readonly Reach[]): string[] => unique(linked.flatMap((reach) => reach.sources.filter(({ from }) => !rows.now.has(from) && rows.gone.has(from)).map(({ from }) => from)));

const viewRows = (value: unknown): ReadonlyMap<string, Readonly<Record<string, unknown>>> =>
  new Map((Array.isArray(value) ? value : []).filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null && typeof (row as Record<string, unknown>)['viewId'] === 'string').map((row) => [row['viewId'] as string, row] as const));

/**
 * The `views` the agent holds after asking `since`: the answer's own when it was served whole;
 * the held list when `views` did not move; the held list overlaid with a by-id delta (`order`,
 * each changed row whole) or replaced by a list served whole when it did.
 */
export function viewsRead(delta: Record<string, unknown>, held: unknown, whole: boolean): ReadonlyMap<string, Readonly<Record<string, unknown>>> {
  const heldViews = viewRows(typeof held === 'object' && held !== null ? (held as Record<string, unknown>)['views'] : undefined);
  if (whole) return viewRows(delta['views']);
  if (!('views' in delta)) return heldViews;
  const part = delta['views'];
  if (Array.isArray(part)) return viewRows(part);
  const overlay = part as { order?: unknown; changed?: unknown };
  const changed = viewRows(overlay.changed);
  return new Map((Array.isArray(overlay.order) ? overlay.order : []).flatMap((id) => {
    const row = changed.get(String(id)) ?? heldViews.get(String(id));
    return row === undefined ? [] : [[String(id), row] as const];
  }));
}

/** The tables the `time` part the agent holds after `since` names in `notJudged`: the delta's own `time` when it moved, else the one held before. */
export function notJudgedRead(delta: Record<string, unknown>, held: unknown, whole: boolean): readonly string[] {
  const time = whole || 'time' in delta ? delta['time'] : typeof held === 'object' && held !== null ? (held as Record<string, unknown>)['time'] : undefined;
  const list = typeof time === 'object' && time !== null ? (time as { notJudged?: unknown }).notJudged : undefined;
  return Array.isArray(list) ? list.map((entry) => String((entry as { table?: unknown }).table)) : [];
}

/** A filter-reached chart whose count the agent cannot read as its window counts it (or, where the data was replaced since, reads a count, or is not told why there is none), with what it read. */
const uncounted = (views: ReadonlyMap<string, Readonly<Record<string, unknown>>>, linked: readonly Reach[], told: readonly string[]): string[] =>
  linked
    .filter((reach) => reach.rowCount !== undefined || reach.notJudged !== undefined)
    .flatMap((reach) => {
      const read = views.get(reach.viewId)?.['rowCount'];
      if (reach.notJudged !== undefined) {
        if (read !== undefined) return [`${reach.viewId} (read ${String(read)}, not judged: ${reach.notJudged.join(', ')} was replaced since)`];
        const untold = reach.notJudged.filter((table) => !told.includes(table));
        return untold.length === 0 ? [] : [`${reach.viewId} (no count, and time.notJudged does not name ${untold.join(', ')})`];
      }
      const owed = reach.rowCount ?? undefined;
      return read === owed ? [] : [`${reach.viewId} (read ${read === undefined ? 'none' : String(read)}, its window ${owed === undefined ? 'refuses' : `counts ${String(owed)}`})`];
    });

/**
 * REACHES THE AGENT. The agent asks four ways, each the way an agent asks: `viz.whats_here`
 * with `since` (the parts that moved), the acts page (`viz.whats_here { of: ['acts'] }`, under a
 * host delivery), `viz.recent_acts` (the newest acts, values granted) and
 * `viz.selection_changes` (the selections committed after its marker). `yes` when one of the
 * four has news, every fact in `tells` is in one of them, and every chart the gesture reached
 * through a link is named in one of them (`namedIn`: on the row of each source whose clause into
 * the chart changed, in a `reaches` entry with the response that clause has, or in `released` when
 * it no longer reaches the chart; a source whose row is gone, by the row the agent held before),
 * and, for every linked chart a filter now reaches, the `views` the agent holds after `since`
 * carry that chart's `rowCount` equal to its own window's count (absent where the window refuses;
 * `viewsRead`; where the window marks its rows as replaced since, no `rowCount` and the `time`
 * held names the table in `notJudged`, `notJudgedRead`). What `viz.why { kind: 'chart' }` answers when the
 * agent asks about each linked chart in turn is said in the evidence and does not change the
 * answer: that is a question per chart the agent has to know to ask, not what it is told.
 */
export function judgeReaches(delta: Record<string, unknown>, page: ActsPage, recent: ActsPage, changes: Readonly<Record<string, unknown>>, tells: readonly string[], linked: readonly Reach[], whyNames: number, held: unknown = {}): Measured {
  const moved = Object.keys(delta).filter((key) => !ENVELOPE.has(key));
  const whole = (delta['since'] as { served?: string } | undefined)?.served !== 'delta';
  const entries = Array.isArray(changes['entries']) ? (changes['entries'] as readonly unknown[]) : [];
  const news = JSON.stringify([moved.map((key) => [key, delta[key]]), page.acts, recent.acts, entries]);
  const said: string[] = [];
  const told = (acts: ActsPage['acts']): string => `${acts.map((act) => String(act['kind'])).join('+')} by ${unique(acts.map((act) => String(act['by']))).join('+')}`;
  if (page.status !== 'ready') said.push(`acts page: ${page.status}${page.reason !== undefined ? ` (${page.reason})` : ''}`);
  else if (page.acts.length === 0) said.push('acts page: no new act');
  else said.push(`acts page: ${told(page.acts)}`);
  if (recent.status !== 'ready') said.push(`recent acts: ${recent.status}`);
  else said.push(recent.acts.length === 0 ? 'recent acts: no new act' : `recent acts: ${told(recent.acts)}`);
  if (changes['status'] === 'was unavailable') said.push(`selection changes: unavailable before the gesture (${String(changes['reason'])})`);
  else if (changes['status'] !== 'ready') said.push(`selection changes: ${String(changes['status'])} (${String(changes['reason'])})`);
  else said.push(entries.length === 0 ? 'selection changes: none' : `selection changes: ${String(entries.length)}`);
  said.push(whole ? 'since: the whole answer, no delta' : moved.length === 0 ? 'since: nothing moved' : `since: ${moved.join(', ')} moved`);
  const untold = tells.filter((fact) => !news.includes(fact));
  if (untold.length > 0) said.push(`not told: ${untold.join(', ')}`);
  const parts = Object.fromEntries(moved.map((key) => [key, delta[key]])); // keyed by part, so a row is seen under its list's name
  const heldRows = selectionRows(held);
  const named = readable(selectionRows([parts, page.acts, recent.acts, entries]), heldRows, whole ? [] : moved);
  const unnamed = linked.filter((reach) => !namedIn(named, reach));
  const gone = viaHeld(named, linked);
  if (linked.length > 0) said.push(unnamed.length === 0 ? `linked charts named: ${linked.map((r) => r.viewId).join(', ')}${gone.length > 0 ? ` (${gone.join(', ')}: the row is gone, and the row held before lists them)` : ''}` : `linked charts not named: ${unnamed.map((r) => `${r.viewId} (${unnamedSources(named, r).join('; ')})`).join(', ')}`);
  if (unnamed.length > 0) said.push(`viz.why, asked chart by chart, names a reaching commit for ${String(whyNames)} of ${String(linked.length)}`);
  const counted = linked.filter((reach) => reach.rowCount !== undefined && reach.notJudged === undefined);
  const unjudged = linked.filter((reach) => reach.notJudged !== undefined);
  const views = viewsRead(delta, held, whole);
  const miscounted = uncounted(views, linked, notJudgedRead(delta, held, whole));
  if (miscounted.length > 0) said.push(`row counts not read: ${miscounted.join(', ')}`);
  else {
    if (counted.length > 0) said.push(`row counts read: ${counted.map((r) => `${r.viewId} ${r.rowCount === null ? 'none (its window refuses)' : String(r.rowCount)}`).join(', ')}`);
    if (unjudged.length > 0) said.push(`row counts not judged: ${unjudged.map((r) => r.viewId).join(', ')} (time.notJudged: ${unique(unjudged.flatMap((r) => r.notJudged!)).join(', ')} replaced since)`);
  }
  const hasNews = (!whole && moved.length > 0) || page.acts.length > 0 || recent.acts.length > 0 || entries.length > 0;
  const yes = hasNews && untold.length === 0 && unnamed.length === 0 && miscounted.length === 0;
  if (yes) {
    // the default port is `since`; the other three are opened by the host (README: "What the harness turns on")
    const sinceNews = whole ? '' : JSON.stringify(moved.map((key) => [key, delta[key]]));
    const sinceNamed = readable(selectionRows(whole ? [] : parts), heldRows, whole ? [] : moved);
    const notBySince = [...tells.filter((fact) => !sinceNews.includes(fact)), ...linked.filter((reach) => !namedIn(sinceNamed, reach)).map((reach) => JSON.stringify(reach.viewId))];
    if (whole || moved.length === 0 || notBySince.length > 0) {
      const optIn = ([['acts page', page.acts], ['recent acts', recent.acts], ['selection changes', entries]] as const)
        .filter(([, said]) => said.length > 0 && tells.every((fact) => sinceNews.includes(fact) || JSON.stringify(said).includes(fact)) && linked.every((reach) => namedIn(sinceNamed, reach) || namedIn(readable(selectionRows(said), new Map(), []), reach)))
        .map(([port]) => port);
      said.push(`the default port alone does not tell it (${whole ? 'since serves the whole answer' : moved.length === 0 ? 'nothing moved' : `since does not say ${notBySince.join(', ')}`}); the opt-in ${optIn.length > 0 ? optIn.join(', ') : 'ports together'} ${optIn.length === 1 ? 'does' : 'do'}`);
    }
  }
  return { is: yes ? 'yes' : 'no', evidence: said.join('; ') };
}

// ── the same state, the same picture ────────────────────────────────────────────


/**
 * The session's own overview and every commit, whole, with who acted and when made the same on
 * both sides (`compare.ts · masked`): what the column "the agent can do it" compares.
 */
export async function stateOf(world: World): Promise<Record<string, unknown>> {
  const overview = (await world.session.overview()) as unknown as Record<string, unknown>;
  return masked({ ...overview, commits: world.session.commits('anywhere') }) as Record<string, unknown>;
}

const differing = (a: Record<string, string>, b: Record<string, string>): string[] => unique([...Object.keys(a), ...Object.keys(b)]).filter((key) => a[key] !== b[key]);

/** Paths named by their part, with the fields under it: `clearedSelections, commits (cause.revertOf)`. */
function byPart(paths: readonly string[]): string {
  const parts = new Map<string, string[]>();
  for (const path of paths) {
    const cut = path.search(/\.| \(/);
    const part = cut < 0 ? path : path.slice(0, cut);
    const rest = cut < 0 ? '' : path[cut] === '.' ? path.slice(cut + 1) : path.slice(cut + 2, -1);
    parts.set(part, [...(parts.get(part) ?? []), ...(rest === '' ? [] : [rest])]);
  }
  return [...parts].map(([part, rests]) => (rests.length === 0 ? part : `${part} (${unique(rests).join(', ')})`)).join(', ');
}

/**
 * A screen with who acted, and React's generated ids, taken out. Who acted is drawn in five
 * ways: the actors `agent` and `user`, the author kind `human`, the screen's name for an agent
 * author (`the analyst`), the tag a note carries only when an agent wrote it, and the time
 * bar's writer of a step (`data-writer`, and its words `by a person` / `by an agent`).
 */
function comparable(screen: Screen): Record<string, string> {
  const plain = (html: string): string =>
    html
      .replace(/:r[0-9a-z]+:/g, ':r:')
      .replace(/<span class="vzf-note-tag">by the analyst<\/span>/g, '')
      .replace(/\bdata-writer="(?:person|agent)"/g, 'data-writer="who"')
      .replace(/\bby (?:a person|an agent)\b/g, 'who')
      .replace(/\b(?:by )?(?:the analyst|agent|user|human)\b/g, 'who');
  return Object.fromEntries(Object.entries(screen).map(([part, html]) => [part, plain(html)]));
}

export function refusal(result: ToolResult): string | undefined {
  if (result['ok'] !== false) return undefined;
  const rejection = result['rejection'] as { detail?: string } | undefined;
  const gap = result['gap'] as { detail?: string } | undefined;
  return String(rejection?.detail ?? result['detail'] ?? gap?.detail ?? result['error'] ?? result['reason'] ?? 'refused');
}

const short = (text: string): string => (text.length > 110 ? `${text.slice(0, 107)}...` : text);

/** One tool call the agent made: the tool and its verb or action, and the refusal when it was refused. */
export interface Call {
  readonly name: string;
  readonly refused?: string;
}

/** `1 call (viz.dispatch select) ends`, `2 calls (…) end`: how many calls and which, with the verb that agrees. */
const theCalls = (calls: readonly Call[], one: string, many: string): string =>
  `${String(calls.length)} call${calls.length === 1 ? '' : 's'} (${calls.map((call) => call.name).join(', ')}) ${calls.length === 1 ? one : many}`;

/**
 * THE AGENT CAN DO IT. One rule for every row: `yes` when the port's existing tools, in any
 * number of calls, leave in the agent's session everything the person's gesture leaves in the
 * person's: the session's overview and every commit, compared whole (`compare.ts`). Who acted
 * and when differ by nature, so they are compared by presence; a field the library demands of
 * an agent only (`AGENT_ONLY`) may be on the agent's side alone; and no entry the calls added
 * may name anyone but `agent`. Whether the record names who acted at all is the column
 * "recorded"'s question, not this one's. A row may name what the session must hold for the act
 * to have happened at all (`holds`): when the person's gesture does not leave it, the act's end
 * state is those facts, and the calls must leave them. `no` when anything the person's gesture
 * leaves is missing (named in the evidence), a call is refused, or (with no calls) the row's
 * `missing` says what no tool can do. A field the agent's side holds beyond the person's and
 * beyond `AGENT_ONLY` has no answer under this rule, so it throws. The evidence says how many
 * calls and which.
 */
export function judgeAgentCan(calls: readonly Call[] | undefined, missing: string | undefined, person: Record<string, unknown>, agent: Record<string, unknown> | undefined, holds: readonly string[], actors: readonly string[]): Measured {
  if (calls === undefined || agent === undefined) return { is: 'no', evidence: `no sequence of the port's tools reaches it: ${missing ?? 'the row does not say what is missing'}` };
  const refused = calls.find((call) => call.refused !== undefined);
  if (refused !== undefined) {
    const which = calls.length === 1 ? '' : ` (call ${String(calls.indexOf(refused) + 1)} of ${String(calls.length)})`;
    return { is: 'no', evidence: `the call ${refused.name} is refused${which}: ${short(refused.refused ?? '')}` };
  }
  const strangers = actors.filter((name) => name !== 'agent');
  const they = calls.length === 1 ? 'it' : 'they';
  const named = strangers.length > 0 ? `an entry ${they} added names ${strangers.join('+')}, not the agent` : actors.length === 0 ? `no entry ${they} added names who acted, as none of the person's does` : `every entry ${they} added names agent`;
  const lost = holds.filter((fact) => !JSON.stringify(person).includes(fact));
  if (lost.length > 0) {
    const missed = holds.filter((fact) => !JSON.stringify(agent).includes(fact));
    if (missed.length > 0) return { is: 'no', evidence: `neither the person's gesture nor ${theCalls(calls, 'leaves', 'leave')} ${missed.join(', ')}` };
    return { is: strangers.length === 0 && actors.length > 0 ? 'yes' : 'no', evidence: `the person's gesture does not leave ${lost.join(', ')}, and ${theCalls(calls, 'does', 'do')}; ${named}` };
  }
  const differs = compareRecords(person, agent);
  const more = differs.extra.length === 0 ? '' : `; ${they} also leave${calls.length === 1 ? 's' : ''} ${byPart(differs.extra)}`;
  if (differs.missing.length > 0) return { is: 'no', evidence: `${theCalls(calls, 'is accepted and does', 'are accepted and do')} not leave what the person's gesture leaves in: ${byPart(differs.missing)}${more}` };
  if (differs.extra.length > 0) {
    throw new Error(`the agent's calls leave all the person's gesture leaves, and more: ${differs.extra.join(', ')}. The rule has no answer for that: if the library demands it of an agent only, add it to compare.ts · AGENT_ONLY with its reason; otherwise make the row's calls leave the person's record`);
  }
  const [first, ...others] = differs.allowedAt;
  const where = first === undefined ? '' : `: ${first.path} is ${JSON.stringify(first.person)} for the person and ${JSON.stringify(first.agent)} for the agent${others.length > 0 ? ` (the same at ${others.map((at) => at.path).join(', ')})` : ''}`;
  const besides = differs.allowed.length === 0 ? '' : `; ${they} also leave${calls.length === 1 ? 's' : ''} ${differs.allowed.map((field) => `${field} (${AGENT_ONLY[field] ?? ''})`).join(', ')}${where}`;
  return { is: strangers.length === 0 ? 'yes' : 'no', evidence: `${theCalls(calls, 'ends', 'end')} in the person's state; ${named}${besides}` };
}

// ── what the screen says ────────────────────────────────────────────────────────

/**
 * What a part of the screen says, as a person reads it: its text, the value of its fields, and
 * the labels a screen reader reads out (`aria-label`, `title`). Markup, classes and data
 * attributes are not read: a fact hidden there is not on the screen.
 */
export function textOf(html: string | undefined): string {
  if (html === undefined) return '';
  const holder = document.createElement('template');
  holder.innerHTML = html;
  const labels = [...holder.content.querySelectorAll('[aria-label], [title], input[value]')].flatMap((el) => ['aria-label', 'title', 'value'].map((name) => el.getAttribute(name) ?? ''));
  return [holder.content.textContent ?? '', ...labels].join('\n');
}

/**
 * A fact as the screen writes it. A row may give the words itself (`drawn`); else a chart's id
 * is the chart's label, a range `[a,b]` is `a – b`, and a JSON string loses its quotes.
 */
export function screenWords(fact: string, labels: Readonly<Record<string, string>>, drawn: Readonly<Record<string, string>>): string {
  const given = drawn[fact];
  if (given !== undefined) return given;
  let value: unknown;
  try {
    value = JSON.parse(fact);
  } catch {
    return fact;
  }
  if (typeof value === 'string') return labels[value] ?? value;
  if (Array.isArray(value) && value.length === 2 && value.every((bound) => typeof bound === 'number')) return `${String(value[0])} – ${String(value[1])}`;
  return fact;
}

/**
 * SHOWS ON SCREEN. Both screens stay open through the act. `yes` when the person's gesture
 * changes at least one part of the person's screen; every fact the row tells (in the screen's
 * words) is said by a part that changed, and said there by the gesture (the part says it more
 * often than before, so a word the screen held anyway cannot pass); every part the row says the gesture is about
 * (`shows`) changed and says the facts the row names for it; the agent's calls reached the act;
 * and after them (and the host's re-read) every part of the agent's screen is the person's,
 * who acted aside. A chart's own part and its editor are read with the chart's label as their
 * title (`titles`), as a host draws them under one.
 */
export interface AgentAct {
  /** The agent's screen after its calls, or nothing when no tool call is made. */
  readonly screen: Screen | undefined;
  readonly refused: boolean;
  /** True when the calls reached the act (the column before measured yes). */
  readonly reached: boolean;
}

/** How many times a text says a fact. */
const times = (text: string, fact: string): number => (fact === '' ? 0 : text.split(fact).length - 1);

export function judgeOnScreen(before: Screen, person: Screen, act: AgentAct, local: string | undefined, words: readonly string[], shows: Readonly<Record<string, readonly string[]>>, titles: Readonly<Record<string, string>>): Measured {
  const changed = Object.keys(person).filter((part) => person[part] !== before[part]);
  const own = local === undefined ? '' : `; ${local}`;
  const agent = act.screen;
  if (agent === undefined) return { is: 'no', evidence: `no tool call to show${own}` };
  if (act.refused) return { is: 'no', evidence: `the tool call is refused, so there is nothing to show${own}` };
  // a part says a fact only when the gesture put it there: what the part already said before does not count, so it must say the fact more often than it did
  const says = (part: string, fact: string): boolean => times(`${titles[part] ?? ''}\n${textOf(person[part])}`, fact) > times(`${titles[part] ?? ''}\n${textOf(before[part])}`, fact);
  if (changed.length === 0) return { is: 'no', evidence: `the person's gesture changes no part of the screen${own}` };
  const still = Object.keys(shows).filter((part) => !changed.includes(part));
  if (still.length > 0) return { is: 'no', evidence: `the part the gesture is about does not change: ${still.join(', ')} (changed: ${changed.join(', ')})${own}` };
  const unsaid = words.filter((fact) => !changed.some((part) => says(part, fact)));
  if (unsaid.length > 0) return { is: 'no', evidence: `no part the gesture changed says: ${unsaid.join(', ')} (changed: ${changed.join(', ')})${own}` };
  const blank = Object.entries(shows).flatMap(([part, facts]) => facts.filter((fact) => !says(part, fact)).map((fact) => `${part} does not say ${fact}`));
  if (blank.length > 0) return { is: 'no', evidence: `${blank.join('; ')}${own}` };
  if (!act.reached) return { is: 'no', evidence: `the tool calls do not reach the act, so they make nothing of it to show${own}` };
  const a = comparable(person);
  const b = comparable(agent);
  const differs = differing(a, b);
  if (differs.length > 0) return { is: 'no', evidence: `after the agent's call the screen differs from the person's in: ${differs.join(', ')}` };
  const about = Object.keys(shows);
  return { is: 'yes', evidence: `the same ${String(changed.length)} parts change: ${changed.join(', ')}${about.length > 0 ? `; ${about.join(', ')} say${about.length === 1 ? 's' : ''} what was done` : ''}` };
}

/**
 * SHOWS ON SCREEN, FOR A PERSON'S YES OR NO. No tool can state one, by law, so the rule above
 * (the agent's calls reach the act) cannot hold. The column asks instead whether the person
 * answers ON the screen: the agent's held call is shown by `onScreen` with `ask`; the pointer
 * goes to the act's place and says it waits before the person is asked; nothing of the act lands
 * before the answer. A yes: the press is drawn after it, the act lands, and a part of the
 * person's screen changes. A no: no press, the pointer says it was declined, and nothing lands.
 * Read from the pointer's own log (`actsOnApprovals.ts`).
 */
export interface AskedOnScreen {
  /** What the pointer drew, in order (`says …`, `press`), with `asked` where the person was asked. */
  readonly pointer: readonly string[];
  /** Whether a commit landed between the call being shown and the person being asked. */
  readonly landedBeforeAnswer: boolean;
  /** Commits the call landed. */
  readonly landed: number;
  /** The approval each commit the call landed carries, in order (`undefined` for none). */
  readonly approvals: readonly unknown[];
  /** The person's answer the row gives on the screen. */
  readonly answer: { readonly approval: { readonly by: string; readonly approver?: string } } | { readonly decline: unknown };
  /** What the call answered. */
  readonly result: Readonly<Record<string, unknown>>;
}

export function judgeAsked(asked: AskedOnScreen, before: Screen, person: Screen): Measured {
  const at = asked.pointer.indexOf('asked');
  if (at < 0) return { is: 'no', evidence: 'the person was never asked on the screen' };
  if (!asked.pointer.slice(0, at).some((line) => line.startsWith('says Waiting for a yes or a no'))) return { is: 'no', evidence: 'the pointer did not wait at the act\'s place before the person was asked' };
  if (asked.landedBeforeAnswer) return { is: 'no', evidence: 'the act landed before the person answered' };
  const after = asked.pointer.slice(at + 1);
  const changed = Object.keys(person).filter((part) => person[part] !== before[part]);
  const parts = changed.length === 0 ? 'no part of the screen changes' : `${String(changed.length)} parts change: ${changed.join(', ')}`;
  const shownAs = (asked.result['shown'] as { readonly status?: unknown } | undefined)?.status;
  const opening = 'onScreen shows the held act: the pointer waits at its place, the person is asked, nothing lands before the answer';
  if (asked.result['reason'] === 'DECLINED') {
    if (after.includes('press') || asked.landed > 0) return { is: 'no', evidence: 'a press was drawn, or something landed, for a declined act' };
    if (shownAs !== 'declined' || !after.some((line) => line.startsWith('says Declined'))) return { is: 'no', evidence: 'the pointer does not say the act was declined' };
    return { is: 'yes', evidence: `${opening}; then no press, the pointer says it was declined, nothing lands, and ${parts}` };
  }
  if (!after.includes('press') || asked.landed === 0 || changed.length === 0) return { is: 'no', evidence: `after the yes: ${after.includes('press') ? 'a press' : 'no press'}, ${String(asked.landed)} commits, and ${parts}` };
  // the row's claim: the commit carries the person's own yes, by `user`, under the approver the row names
  const given = 'approval' in asked.answer ? asked.answer.approval : undefined;
  const theirs = given !== undefined && given.by === 'user' ? JSON.stringify(given) : undefined;
  const carried = asked.approvals.map((approval) => JSON.stringify(approval) ?? 'none');
  if (theirs === undefined || carried.some((one) => one !== theirs)) return { is: 'no', evidence: `the commits landed do not carry the person's yes${theirs !== undefined ? ` ${theirs}` : ''}: they carry ${carried.join(', ')}` };
  return { is: 'yes', evidence: `${opening}; then the press, ${String(asked.landed)} commit carrying the yes the person gave, ${theirs}, and ${parts}` };
}
