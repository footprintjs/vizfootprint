/**
 * WHAT IS NEW, in its own order: a commit of an open call goes to its step, any other one is news for the list. So is a way to
 * another place in the log, and so are new rows under the charts. A session does not say who did these two, so the list says
 * that nobody knows. The first line says what the dashboard brings along, and the last one that all of it is gone.
 */
import type { CommitRecord } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';
import { actorOf, approverOf } from './actors.js';
import type { OpenCalls } from './calls.js';
import { listChangesOf, placeName } from './changes.js';
import { Data, type Versions } from './data.js';
import { namesOf } from './names.js';
import { Place } from './place.js';
import { quietly } from '../agent/quietly.js';
import type { ActionList, BeginOptions, Changes, OwnStep } from './types.js';

interface Parts {
  readonly session: InteractionSession;
  readonly calls: OpenCalls;
  /** The name of the action that a commit from outside the list stands under. */
  readonly action: string;
  readonly prefix: string;
}

/** What nobody known has done, and what stands on nothing that was told before. */
const BY_NOBODY_KNOWN: BeginOptions = { by: { kind: 'unknown' }, reads: [] };

/** To open a saved session is nobody's act. The place where it ends is told. */
const isReplayed = (commit: CommitRecord): boolean => commit.cause.replayed === true;

/** Listens to the session for a list. Gives back the way to hand everything over now, and the way out. */
export function followLog(list: ActionList, { session, calls, action, prefix }: Parts) {
  const log = () => session.commits('anywhere');
  const place = new Place(session, prefix);
  const data = new Data(session, prefix);
  let next = log().length;
  let [isLooking, isLeaving, isOver] = [false, false, false];
  let unsubscribe: ReturnType<NonNullable<InteractionSession['onSessionChange']>> | undefined;
  /** A session that is just opening a saved log stands at one place after the other, and at none of them for good. */
  const isOpening = (): boolean => unsubscribe?.ready?.() === false;

  const newsOf = (commit: CommitRecord): BeginOptions => ({
    by: actorOf(commit),
    ...(commit.approval && { approved: approverOf(commit.approval) }),
    input: namesOf(commit),
    reads: [placeName(prefix)], // a commit stands on the one before it
  });

  /** A list that breaks before the line has begun hears of the same thing again at its next look. */
  function tell(name: string, news: BeginOptions, changes: Changes, told: () => void): void {
    const line = list.begin(name, news);
    told();
    line.done(changes);
  }
  /** Also where nothing has happened on the dashboard yet: the list can be from an earlier visit, and know of another one. */
  function joined(at: string | null): void {
    const rows = data.newRows() ?? {};
    tell('joined', BY_NOBODY_KNOWN, { ...place.changesTo(at), ...data.changesTo(rows) }, () => {
      place.standsAt(at);
      data.standsOn(rows);
    });
  }
  /** Whatever stands in this place next has none of it, and counts its commits from the start again. */
  const left = (): void => tell('left', BY_NOBODY_KNOWN, { ...place.gone, ...data.gone }, () => undefined);

  function wentTo(to: string | null): void {
    if (place.told === undefined) return joined(to);
    const changes = place.changesTo(to);
    if (changes) tell(action, { ...BY_NOBODY_KNOWN, input: { verb: 'seek', to } }, changes, () => place.standsAt(to));
  }
  function gotRows(seen?: Versions): void {
    const rows = data.newRows(seen);
    if (rows) tell(action, { ...BY_NOBODY_KNOWN, input: { verb: 'refresh', tables: Object.keys(rows) } }, data.changesTo(rows), () => data.standsOn(rows));
  }
  function landed(commit: CommitRecord): void {
    wentTo(commit.parent); // whoever made this commit stood there
    if (commit.data) gotRows(commit.data); // and saw these rows
    const step = calls.stepOf(commit);
    const changes = listChangesOf(commit, prefix);
    const told = (): void => {
      next += 1;
      place.standsAt(commit.id);
    };
    if (!step) return tell(action, newsOf(commit), changes, told);
    told();
    quietly(() => step.landed(changes));
  }

  /** The page can make the list look again while a line is written. That look has nothing to add: this one goes on. */
  function look(): void {
    if (isLooking || isOver) return;
    isLooking = true;
    try {
      for (let all = log(); next < all.length; ) {
        if (isReplayed(all[next]!)) next += 1;
        else landed(all[next]!);
        if (next === all.length) all = log(); // a list or a page can land something from inside the line that it is told
      }
      if (isOpening()) return;
      wentTo(session.cursor());
      gotRows();
    } finally {
      isLooking = false;
      if (isLeaving) goAway();
    }
  }

  const listening = list.listen(look);
  function handOver(): void {
    if (next < log().length || place.isBehind || data.isBehind) quietly(() => listening.heard());
  }
  /** What is new is told first. A list that was told nothing was never joined to the end, so nothing is gone from it. */
  function goAway(): void {
    isLeaving = false;
    if (place.told !== undefined) handOver();
    isOver = true; // a list can look a last time when it stops
    if (place.told !== undefined) quietly(left);
    quietly(() => listening.stop());
  }
  try {
    unsubscribe = session.onSessionChange?.(handOver);
  } catch (fault) {
    isOver = true;
    quietly(() => listening.stop()); // a session that cannot be listened to leaves nothing in the list
    throw fault;
  }
  return {
    handOver,
    /** For a call that has just begun at `from`: where the dashboard stands otherwise now, and no commit says why, this call did it. */
    moved(step: Pick<OwnStep, 'landed'>, from: string | null): void {
      const to = session.cursor();
      const changes = place.told === from && next === log().length && place.changesTo(to);
      if (!changes) return;
      place.standsAt(to);
      quietly(() => step.landed(changes));
    },
    /** Nobody tells the list any more what changes. */
    isOver: (): boolean => isOver,
    stop(): void {
      unsubscribe?.();
      if (isLooking) isLeaving = true; // a page can leave from inside a line: that one is written to its end first
      else goAway();
    },
  };
}

export type News = ReturnType<typeof followLog>;
