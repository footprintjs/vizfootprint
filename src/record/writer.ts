import type { CommitBundle, UntrackedSource } from 'foottrace';
import { EventLog, RecordFrame, SharedMemory } from 'foottrace/write';
import { escapeQuote } from '../name/quote.js';
import type { Change } from './standing.js';
import { SessionRecordError, type StartEntry } from './types.js';

/** One step as the record takes it. */
export interface WrittenStep {
  readonly id: string;
  readonly verb: string;
  readonly name: string;
  readonly reads: readonly string[];
  readonly marks: ReadonlySet<UntrackedSource>;
  readonly changes: readonly Change[];
}

/** What separates the parts of a path inside foottrace. A key that holds it could not be found again. */
const SEPARATOR = '\u001f';

/**
 * THE ONE PLACE THAT WRITES A RECORD, with foottrace's own writer and none of its rules copied here. A step reads before it
 * writes, so what it wrote carries what it used (`writeProvenance`), and a value is held as what changed (`commitValues`).
 */
export class RecordWriter {
  readonly #heap: SharedMemory;
  readonly #log: EventLog;

  constructor(start: ReadonlyMap<string, StartEntry>) {
    for (const key of start.keys()) writable(key);
    this.#heap = new SharedMemory(undefined, Object.fromEntries(start));
    this.#log = new EventLog(this.#heap.getState());
  }

  step({ id, verb, name, reads, marks, changes }: WrittenStep): void {
    const frame = new RecordFrame(this.#heap, this.#log);
    frame.useEncoding({ commitValues: 'delta', writeProvenance: 'reads-prefix' });
    for (const key of reads) frame.noteRead([], key);
    for (const [key, entry] of changes) frame.write(frame.at([], writable(key)), entry, entry === undefined ? 'delete' : 'set');
    frame.commit(() => ({ stage: name, stageId: verb, runtimeStageId: id, untrackedSources: marks })); // foottrace leaves an empty set out itself
  }

  get record(): { readonly commitLog: CommitBundle[]; readonly initialState: Record<string, unknown> } {
    return { commitLog: this.#log.list(), initialState: this.#log.getInitialState() };
  }
}

function writable(key: string): string {
  if (key.includes(SEPARATOR)) throw new SessionRecordError(`the name behind ${escapeQuote(key)} holds a character (U+001F) that a record cannot carry in a key`);
  return key;
}
