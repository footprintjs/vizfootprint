/**
 * THE FOUR RULES. Each function here judges one column from what was read out of real worlds;
 * none reads a source file. `README.md` repeats the rules for people.
 */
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

/** The reason on the last commit the gesture added, or one of the agent's own when it added none. */
export function reasonOf(before: RecordNow, after: RecordNow): string {
  const last = added(before.commits, after.commits).at(-1)?.['cause'] as { intent?: string } | undefined;
  return last?.intent ?? 'worth a second look';
}
/** Everything the record every session keeps gained between two readings, as one text. */
export const gained = (before: RecordNow, after: RecordNow): string =>
  JSON.stringify([added(before.commits, after.commits), added(before.bookmarks, after.bookmarks), added(before.saved, after.saved), added(before.events, after.events)]);
/** The kinds of act the opt-in journal gained between two readings. */
export const journalKinds = (before: RecordNow, after: RecordNow): string[] => unique(added(before.journal, after.journal).map((act) => String(act['kind'])));

/**
 * RECORDED. Judged on the record EVERY session keeps with no host opt-in: the commit log, the
 * bookmark store, the saved-selection store and the path events. `yes` when the gesture added
 * an entry there that names the person, and that keeps the reason whenever the door was handed
 * one. What the opt-in ordered journal holds is said in the evidence and does not change the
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
    who ||= by.includes('user');
    why ||= reasons > 0;
    said.push(`${String(commits.length)} commit${commits.length > 1 ? 's' : ''} by ${by.join('+')}, ${reasons === commits.length ? 'with the reason' : reasons === 0 ? 'no reason' : 'some with the reason'}`);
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
  if (gaps.length > 0) said.push(`gap ${unique(gaps.map((g) => String(g['code']))).join('+')}`);
  const kept = commits.length > 0 || said.some((s) => s.startsWith('bookmark store') || s.startsWith('saved-selection store') || s.startsWith('path event'));
  if (!kept && gaps.length === 0) said.push('nothing in the log, the stores or the path events');
  const entries = gained(before, after);
  const absent = kept ? records.filter((fact) => !entries.includes(fact)) : [];
  if (absent.length > 0) said.push(`the entry does not hold: ${absent.join(', ')}`);
  if (agentReasonLost) said.push("the reason an agent's call gives is not kept");
  const journal = added(before.journal, after.journal);
  said.push(journal.length === 0 ? 'opt-in journal: nothing' : `opt-in journal: ${unique(journal.map((j) => String(j['kind']))).join('+')} by ${unique(journal.map((j) => String(j['by']))).join('+')}`);
  const yes = kept && who && (!givesReason || why) && absent.length === 0 && !agentReasonLost;
  return { is: yes ? 'yes' : 'no', evidence: said.join('; ') };
}

/** Who acted, when, and under which read position: what two worlds in the same state may differ in. */
const WHO_KEYS = new Set(['requestedBy', 'computedBy', 'by', 'editedBy', 'authoredBy', 'author', 'commitId', 'asOf', 'basis', 'parts']);
const ISO_TIME = /^\d{4}-\d\d-\d\dT/;
const withoutWho = (key: string, inner: unknown): unknown => (WHO_KEYS.has(key) || (typeof inner === 'string' && ISO_TIME.test(inner)) ? undefined : inner);
/** The two actors' names inside a value (an annotation's own lane, a proposed chart's author), made one. */
const anyone = (text: string): string => text.replace(/\b(agent|user)\b/g, 'who');

// ── what an agent is told ───────────────────────────────────────────────────────

/** The parts of a `since` answer that carry news. The rest is its envelope. */
const ENVELOPE = new Set(['ok', 'asOf', 'basis', 'since', 'omitted', 'parts']);

export interface Reach {
  readonly viewId: string;
  readonly response: string;
}

export function clausesByView(world: World): Record<string, string> {
  const out: Record<string, string> = {};
  for (const view of world.store.getState().views) out[view.viewId] = JSON.stringify(world.session.clausesFor(view.viewId), withoutWho);
  return out;
}

/** The charts whose reaching clauses changed, with what each now does. A chart that only lost a clause answers `cleared`. */
export function linkedCharts(world: World, before: Record<string, string>, after: Record<string, string>, own: readonly string[]): Reach[] {
  return Object.keys(after)
    .filter((viewId) => after[viewId] !== before[viewId] && !own.includes(viewId))
    .map((viewId) => ({ viewId, response: unique(world.session.clausesFor(viewId).map((clause) => String(clause.response))).join('+') || 'cleared' }));
}

/**
 * REACHES THE AGENT. The agent asks four ways, each the way an agent asks: `viz.whats_here`
 * with `since` (the parts that moved), the acts page (`viz.whats_here { of: ['acts'] }`, under a
 * host delivery), `viz.recent_acts` (the newest acts, values granted) and
 * `viz.selection_changes` (the selections committed after its marker). `yes` when one of the
 * four has news, every fact in `tells` is in one of them, and every chart the gesture reached
 * through a link is named in one of them. What `viz.why { kind: 'chart' }` answers when the
 * agent asks about each linked chart in turn is said in the evidence and does not change the
 * answer: that is a question per chart the agent has to know to ask, not what it is told.
 */
export function judgeReaches(delta: Record<string, unknown>, page: ActsPage, recent: ActsPage, changes: Readonly<Record<string, unknown>>, tells: readonly string[], linked: readonly Reach[], whyNames: number): Measured {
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
  const unnamed = linked.filter((reach) => !news.includes(JSON.stringify(reach.viewId)));
  if (linked.length > 0) said.push(unnamed.length === 0 ? `linked charts named: ${linked.map((r) => r.viewId).join(', ')}` : `linked charts not named: ${unnamed.map((r) => `${r.viewId} (${r.response})`).join(', ')}`);
  if (unnamed.length > 0) said.push(`viz.why, asked chart by chart, names a reaching commit for ${String(whyNames)} of ${String(linked.length)}`);
  const hasNews = (!whole && moved.length > 0) || page.acts.length > 0 || recent.acts.length > 0 || entries.length > 0;
  return { is: hasNews && untold.length === 0 && unnamed.length === 0 ? 'yes' : 'no', evidence: said.join('; ') };
}

// ── the same state, the same picture ────────────────────────────────────────────


/** The session's own overview, without who acted and when: two worlds in the same state answer the same. */
export async function stateOf(world: World): Promise<Record<string, string>> {
  const overview = (await world.session.overview()) as unknown as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [part, value] of Object.entries(overview)) {
    if (WHO_KEYS.has(part)) continue;
    out[part] = anyone(JSON.stringify(value, withoutWho));
  }
  out['commits'] = anyone(JSON.stringify(world.session.commits('anywhere').map((c) => [c.id, c.viewId, c.kind, c.field, c.value]), withoutWho));
  return out;
}

const differing = (a: Record<string, string>, b: Record<string, string>): string[] => unique([...Object.keys(a), ...Object.keys(b)]).filter((key) => a[key] !== b[key]);

/**
 * A screen with who acted, and React's generated ids, taken out. Who acted is drawn in four
 * ways: the actors `agent` and `user`, the author kind `human`, the screen's name for an agent
 * author (`the analyst`), and the tag a note carries only when an agent wrote it.
 */
function comparable(screen: Screen): Record<string, string> {
  const plain = (html: string): string =>
    html
      .replace(/:r[0-9a-z]+:/g, ':r:')
      .replace(/<span class="vzf-note-tag">by the analyst<\/span>/g, '')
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

/**
 * THE AGENT CAN DO IT. `yes` when a tool call is accepted and leaves the agent's session in the
 * state the person's gesture left the person's session in (the session's overview and its
 * commits, without who acted and when). A row may name what the session must hold for the
 * gesture to have happened at all (`holds`): two sessions that both lost it are not a match.
 */
export function judgeAgentCan(result: ToolResult | undefined, person: Record<string, string>, agent: Record<string, string> | undefined, holds: readonly string[]): Measured {
  if (result === undefined || agent === undefined) return { is: 'no', evidence: 'no tool performs it' };
  const refused = refusal(result);
  if (refused !== undefined) return { is: 'no', evidence: `the tool call is refused: ${short(refused)}` };
  const held = Object.values(person).join(' ');
  const lost = holds.filter((fact) => !held.includes(fact));
  if (lost.length > 0) return { is: 'no', evidence: `the tool call is accepted and matches the person's state, which does not hold ${lost.join(', ')} either` };
  const differs = differing(person, agent);
  return differs.length === 0 ? { is: 'yes', evidence: "the tool call ends in the person's state" } : { is: 'no', evidence: `the tool call is accepted and the state differs in: ${differs.join(', ')}` };
}

/**
 * SHOWS ON SCREEN. Both screens stay open through the act. `yes` when the person's gesture
 * changes at least one part of the person's screen (and every part the row says it is about),
 * and after the agent's call (and the host's re-read) every part of the agent's screen is the
 * person's, who acted aside.
 */
export function judgeOnScreen(before: Screen, person: Screen, agent: Screen | undefined, refused: boolean, local: string | undefined, shows: readonly string[]): Measured {
  const changed = Object.keys(person).filter((part) => person[part] !== before[part]);
  const own = local === undefined ? '' : `; ${local}`;
  if (agent === undefined) return { is: 'no', evidence: `no tool call to show${own}` };
  if (refused) return { is: 'no', evidence: `the tool call is refused, so there is nothing to show${own}` };
  if (changed.length === 0) return { is: 'no', evidence: `the person's gesture changes no part of the screen${own}` };
  const still = shows.filter((part) => !changed.includes(part));
  if (still.length > 0) return { is: 'no', evidence: `the part the gesture is about does not change: ${still.join(', ')} (changed: ${changed.join(', ')})${own}` };
  const a = comparable(person);
  const b = comparable(agent);
  const differs = differing(a, b);
  if (differs.length > 0) return { is: 'no', evidence: `after the agent's call the screen differs from the person's in: ${differs.join(', ')}` };
  return { is: 'yes', evidence: `the same ${String(changed.length)} parts change: ${changed.join(', ')}` };
}
