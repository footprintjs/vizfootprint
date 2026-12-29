/**
 * `note` — write a finding into the dashboard's notes, citing what it rests on.
 * One `describe` of a note's `caption` (`note:<id>`), the act a person's Save
 * lands from a note cell, with the port's actor as author:
 *
 *   { text, author: { kind: 'agent', model? }, basis: { filters, atCommit }, refs? }
 *
 * - The author is `agent` for an agent's port, with the model the host named
 *   (`notes: { model }`); `human` for a port the host serves to a person
 *   (`as: 'user'`), with no model.
 * - The basis is what the words were written against: the selections in force
 *   (the overview's `filters`, byte for byte what staleness is judged against)
 *   and the cursor. So the note reads stale when the selections move, as a
 *   caption does. No level is stated: a level is the writer's, never the tool's.
 * - What it reads is read at prepare (the overview, the words, the fresh id) and
 *   held; the act a host is shown is the act that lands.
 *
 * AT THE LAND, against the session as it is then:
 * - an edit (`id`) needs the note to be held at the cursor (`UNKNOWN_NOTE`);
 * - replacing words another actor wrote needs that actor's yes, through the
 *   host's door on a held call: `land({ approval: { by: <that actor> } })`.
 *   Without it nothing lands (`NEEDS_APPROVAL`, naming who wrote them). Why: a
 *   note is someone's words, cited in a story; an agent that replaced a
 *   person's words without a yes would speak in their place. The approval is
 *   the host's statement, as everywhere (`../prepared.ts`), and it is recorded
 *   on the commit. The words judged are the ones replaced, the caption's: a
 *   title another actor wrote is left as it is, and asks no yes;
 * - a fresh note's id must still be unused: a call that lands a note between
 *   this one's prepare and land may have taken it (`POSITION_MOVED`);
 * - every ref is judged by the session's prose door, which refuses a commit the
 *   log does not hold, one on another branch, a bookmark or a saved selection
 *   that does not exist, in its own words.
 *
 * A note binds nothing: it lands in the chart text layer only, so no count,
 * selection or chart moves (`law.test.ts`).
 *
 * WHO WROTE IT is the commit's `cause.requestedBy` (this port's actor) and the
 * record's `author`. The commit's `actorMeta` is the note lane's label, the same
 * on every note commit, never the writer (`../../session/README.md`, "A note's
 * `actorMeta` is the lane's label, not its writer").
 */
import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity, Approval } from '../../log/index.js';
import { nameProblem } from '../../name/visible.js';
import { NOTE_PROSE_PREFIX, isNoteSubject, type MentionWorld, type ProseRecord } from '../../prose/index.js';
import type { DispatchAction, InteractionSession } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { landingCall } from '../judged.js';
import { askedActs, refusedCall } from '../prepared.js';
import { positionOf } from '../gestures/position.js';
import { statedIntent } from '../toolCall/action.js';
import { noteWords } from './words.js';
import { freshNoteId, heldNotes, noteAt, noteIdUsed } from './writers.js';

/** What a host states about the notes an agent writes: the model that writes them, recorded as the author's. */
export interface VizNoteOptions {
  /** The model's name, as the host knows it: 1 to 128 characters a reader can see. Recorded on `author.model`. */
  readonly model?: string;
}

/** Why a `note` call wrote nothing, beside the session's own refusals (a `gap`, from its prose door). */
export type VizNoteRefusal =
  | { readonly ok: false; readonly reason: 'PAYLOAD_INVALID'; readonly detail: string }
  | { readonly ok: false; readonly reason: 'UNKNOWN_NOTE'; readonly detail: string; readonly notes: readonly string[] }
  | { readonly ok: false; readonly reason: 'NEEDS_APPROVAL'; readonly detail: string; readonly note: string; readonly writtenBy: Actor }
  | { readonly ok: false; readonly reason: 'POSITION_MOVED'; readonly detail: string; readonly note: string; readonly left: number };

/** Lands one act as `viz.dispatch` does, the approval and the position it was prepared at beside it. */
export type LandAct = (on: InteractionSession, act: DispatchAction, agentCall: AgentCallIdentity | undefined, approval: Approval | undefined, at: string) => Promise<VizToolResult>;

/** The host's `notes` option, read once when the port is made: `undefined` when the tool is not on the menu. */
export function readNoteOptions(raw: unknown): VizNoteOptions | undefined {
  if (raw === undefined || raw === false) return undefined;
  if (raw === true) return {};
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new TypeError('notes must be true, or { model }: the model that writes the notes');
  const property = Object.getOwnPropertyDescriptor(raw, 'model');
  if (property === undefined) return {};
  const model: unknown = 'value' in property ? property.value : undefined;
  if (typeof model !== 'string') throw new TypeError('notes.model must be the model\'s name, as text');
  const problem = nameProblem(model);
  if (problem !== undefined) throw new TypeError(`notes.model ${problem}`);
  return { model };
}

const invalid = (detail: string): VizNoteRefusal => ({ ok: false, reason: 'PAYLOAD_INVALID', detail });

/** The names a link may type, read off the session's own stores: a bookmark's and a saved selection's name, to its id. */
function namesOf(session: InteractionSession): MentionWorld {
  // each store holds a name once, so a name reaches one record
  const bookmarks = new Map(session.bookmarks().map((b) => [b.name, b.id] as const));
  const saved = new Map(session.saved().map((s) => [s.name, s.id] as const));
  // a commit is typed by its id and judged by the prose door, so no commit is looked up here
  return { commits: new Map(), bookmarks, saved };
}

/** A note id that names no note held at the cursor, with the ids that do. */
function unknownNote(note: string, notes: readonly string[], when: string): VizNoteRefusal {
  const held = notes.length > 0 ? `the notes are ${notes.map((n) => JSON.stringify(n)).join(', ')}` : 'there are no notes';
  return { ok: false, reason: 'UNKNOWN_NOTE', notes, detail: `no note ${JSON.stringify(note)} at this position${when === '' ? '' : ` ${when}`} — ${held}; omit id to write a new one` };
}

/** What may stop a prepared note at its land; `undefined` when it may land. */
function judgedAtLand(session: InteractionSession, source: Actor, note: string, edit: boolean, approval: Approval | undefined, at: string): VizNoteRefusal | undefined {
  if (!edit) {
    if (!noteIdUsed(session, note)) return undefined;
    return { ok: false, reason: 'POSITION_MOVED', note, left: 1,
      detail: `the note id ${JSON.stringify(note)} was written by another call since this one was prepared (it was prepared at ${at}, the session stands at ${positionOf(session)}), so nothing was done — prepare the call again` };
  }
  const now = noteAt(session, note);
  if (!now.held) return unknownNote(note, heldNotes(session), 'any more, so nothing was written');
  const writer = now.captionBy;
  if (writer === undefined || writer === source || approval?.by === writer) return undefined;
  return { ok: false, reason: 'NEEDS_APPROVAL', note, writtenBy: writer,
    detail: `the words of note ${JSON.stringify(note)} are words ${JSON.stringify(writer)} wrote, so nothing was written — it needs that actor's yes: the host lands this call with an approval by ${JSON.stringify(writer)}` };
}

/** The `note` route of one port: prepare reads the call and the session, and holds the one act it lands. */
export function noteRoute(session: InteractionSession, source: Actor, options: VizNoteOptions, land: LandAct) {
  return async (args: Readonly<Record<string, unknown>>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> => {
    const id = args['id'];
    if (id !== undefined && (typeof id !== 'string' || !isNoteSubject(NOTE_PROSE_PREFIX + id))) {
      return refusedCall(invalid('id must be the id of a note (letters, digits, _ . -), as whats_here lists the notes; omit it to write a new note'));
    }
    const words = noteWords(args, namesOf(session));
    if ('refused' in words) return refusedCall(invalid(words.refused));
    const overview = await session.overview();
    if (id !== undefined && !overview.notes.some((n) => n.id === id)) return refusedCall(unknownNote(id, overview.notes.map((n) => n.id), ''));
    const note = id ?? freshNoteId(session);
    const at = overview.asOf;
    // the cursor the filters were read at; the session may have moved while the overview was read, and then it is left out
    const cursor = positionOf(session) === at ? session.cursor() : undefined;
    const record: ProseRecord = {
      text: words.text,
      author: source === 'user' ? { kind: 'human' } : { kind: 'agent', ...(options.model !== undefined ? { model: options.model } : {}) },
      basis: { filters: overview.filters, ...(cursor !== undefined ? { atCommit: cursor } : {}) },
      ...(words.refs.length > 0 ? { refs: words.refs } : {}),
    };
    const intent = statedIntent(args);
    const act: DispatchAction = {
      verb: 'describe', viewId: `${NOTE_PROSE_PREFIX}${note}`, slot: 'caption', record,
      cause: { requestedBy: source, computedBy: source, ...(intent !== undefined ? { intent } : {}) },
      ...(correlationId !== undefined ? { correlationId } : {}),
    };
    const held = { session, at, ...askedActs(source, agentCall, [act]) };
    return landingCall({
      tool: 'note', held, act,
      first: (approval) => judgedAtLand(session, source, note, id !== undefined, approval, at),
      asks: async (on, approval) => ({ ...(await land(on, act, agentCall, approval, at)), note }),
    });
  };
}
