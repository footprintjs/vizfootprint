/**
 * WHAT IS NEW, in its own order: a commit of an open call goes to its step, any other one is news for the list. So is a way to
 * another place in the log, and so are new rows under the charts. A session does not say who did these two, so the list says
 * that nobody knows.
 */
import type { CommitRecord } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';
import { actorOf, approverOf } from './actors.js';
import type { OpenCalls } from './calls.js';
import { listChangesOf, placeName } from './changes.js';
import { Data, rowsName, type Versions } from './data.js';
import { namesOf } from './names.js';
import { Place } from './place.js';
import { quietly } from './quietly.js';
import type { ActionList, BeginOptions, Changes, OwnStep } from './types.js';

interface Parts {
  readonly session: InteractionSession;
  readonly calls: OpenCalls;
  /** The name of the action that a commit from outside the list stands under. */
  readonly action: string;
  readonly prefix: string;
}

/** To open a saved session is nobody's act. The place where it ends is told. */
const isReplayed = (commit: CommitRecord): boolean => commit.cause.replayed === true;

/** Listens to the session for a list. Gives back the way to hand everything over now, and the way out. */
export function followLog(list: ActionList, { session, calls, action, prefix }: Parts) {
  const log = () => session.commits('anywhere');
  const place = new Place(session, prefix);
  const data = new Data(session);
  let next = log().length;
  let [isLooking, isOver] = [false, false];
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
  function tell(news: BeginOptions, changes: Changes, told: () => void): void {
    const line = list.begin(action, news);
    told();
    line.done(changes);
  }
  function wentTo(to: string | null): void {
    const changes = place.changesTo(to);
    if (changes) tell({ by: { kind: 'unknown' }, input: { verb: 'seek', to }, reads: [] }, changes, () => place.standsAt(to));
  }
  function gotRows(seen?: Versions): void {
    const rows = data.newRows(seen);
    if (!rows) return;
    const changes = Object.fromEntries(Object.entries(rows).map(([table, version]) => [rowsName(prefix, table), version]));
    tell({ by: { kind: 'unknown' }, input: { verb: 'refresh', tables: Object.keys(rows) }, reads: [] }, changes, () => data.standsOn(rows));
  }
  function landed(commit: CommitRecord): void {
    if (commit.data) gotRows(commit.data); // whoever made this commit saw these rows
    wentTo(commit.parent); // and stood there
    const step = calls.stepOf(commit);
    const changes = listChangesOf(commit, prefix);
    const told = (): void => {
      next += 1;
      place.standsAt(commit.id);
    };
    if (!step) return tell(newsOf(commit), changes, told);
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
      if (!isOpening()) wentTo(session.cursor());
      gotRows();
    } finally {
      isLooking = false;
    }
  }

  const listening = list.listen(look);
  function handOver(): void {
    if (next < log().length || place.isBehind || data.isBehind) quietly(() => listening.heard());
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
    stop(): void {
      unsubscribe?.();
      if (place.told !== undefined) handOver(); // a list that was told nothing was never joined to the end
      isOver = true; // a list can look a last time when it stops
      quietly(() => listening.stop());
    },
  };
}

export type News = ReturnType<typeof followLog>;
