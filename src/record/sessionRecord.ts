import { kindsFrom, type Kinds } from '../def/builtin/kinds/index.js';
import { escapeQuote as q } from '../name/quote.js';
import { calculationOf } from './calculation.js';
import { Dashboard } from './dashboard.js';
import { pathOf } from './path.js';
import { readStep } from './reads/index.js';
import { Used } from './reads/used.js';
import { Standing } from './standing.js';
import { startOf } from './start.js';
import { SessionRecordError, type SavedSession, type SessionRecord, type SessionRecordOptions } from './types.js';
import { RecordWriter } from './writer.js';

/**
 * ONE PATH OF A SESSION AS A FOOTTRACE RECORD, from the two things a page already saves. foottrace then walks it, step by step, and
 * walks back from an answer to the steps that led to it.
 *
 * ```ts
 * import { sliceForKey, keysReadFromMap, timeTravel } from 'foottrace';
 * import { sessionRecord } from 'vizfootprint/record';
 *
 * const { record, reads } = sessionRecord({ def, log: session.log.records });
 * timeTravel(record);                                                      // every step, and what stood after it
 * sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads));  // what led to this answer
 * ```
 *
 * It opens no session and runs nothing. So the answer is the same before a save, after it, and for a file that nobody opened.
 * The log stays the only thing that is saved.
 *
 * **Experimental.** The shape may still change in a minor release.
 *
 * **For the host only, like `session.log`.** The record holds picked values, values that an assistant wrote into a column, and
 * people's own words. No assistant tool answers it. Never hand it to a reader that may not see all of the log.
 *
 * **It holds commits only.** A step back in time, a change of path, a refused act and a bookmark are none. The ordered history
 * has those (`vizfootprint/session`, `restoreOrderedHistory`).
 *
 * Two things are true of every record:
 *
 * - Its start values are those of the definition that you hand in. It does not check that the log was made with that one.
 * - A column stands as the step made it. An open session may have lost it since: when a source brings new rows, or when a saved
 *   session is opened and the column cannot be made again. No step says that it went, and so a later step is read here as
 *   if the column were there.
 */
export function sessionRecord({ def, log, defaultTable, analyses }: SavedSession, { to }: SessionRecordOptions = {}): SessionRecord {
  const { steps, isCommit } = pathOf(log, to);
  const kinds = kindsBrought(analyses);
  const { dashboard, start } = inWords(() => 'the definition cannot be read. `buildDashboard` says what is wrong with a definition', () => {
    const dashboard = new Dashboard(def, defaultTable, kinds);
    return { dashboard, start: startOf(dashboard) };
  });
  const standing = new Standing(dashboard, start);
  const writer = new RecordWriter(start);
  const reads = new Map<string, readonly string[]>();
  const unknown = new Map<string, readonly string[]>();
  const commitOf = new Map<string, string>();
  for (const { commit, id, verb, name } of steps) {
    inWords(() => `commit ${q(commit.id)} cannot be read with this definition. Its value may not be one that a step on ${q(commit.viewId)} has, or \`buildDashboard\` may refuse the definition too`, () => {
      const calculation = calculationOf(commit, dashboard);
      const used = new Used(dashboard, standing);
      readStep(used, commit, calculation, isCommit); // before it lands: a step uses what it finds
      writer.step({ id, verb, name, reads: used.keys, marks: used.marks, changes: standing.land(commit, calculation) });
      reads.set(id, used.keys);
      if (used.sentences.length > 0) unknown.set(id, used.sentences);
      commitOf.set(id, commit.id);
    });
  }
  return { record: writer.record, reads, unknown, commitOf };
}

function kindsBrought(analyses: SavedSession['analyses']): Kinds {
  const problems: string[] = [];
  const kinds = kindsFrom(analyses, problems);
  if (problems.length > 0) throw new SessionRecordError(problems.join('; '));
  return kinds;
}

/** Nobody has judged the definition here, nor what a commit holds: of a log, only the envelope of each commit is. A file may have been damaged. */
function inWords<T>(why: () => string, read: () => T): T {
  try {
    return read();
  } catch (cause) {
    throw cause instanceof SessionRecordError ? cause : new SessionRecordError(why(), { cause });
  }
}
