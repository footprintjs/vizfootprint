/**
 * THE READER'S SLICE, FIELD BY FIELD.
 *
 * `sliceLimits` (`./resolvers.ts`) reads the reader's JSON through a structural type, so a new
 * honesty field would be left out without an error. These lists are every key of the installed
 * reader's slice, node and edge, and of every record inside them that is copied field by field.
 * A reader that changes one stops this file compiling, and whoever updates the list decides
 * whether the new field is a limit.
 *
 * It is compiled twice: with the library, against the development reader, and against each pair
 * of `scripts/release/consumer/engines.mjs`. The development reader stays where it is, so on its
 * own it said nothing when a later one began to name the reads that found nothing.
 */
import type { SliceJSON } from 'foottrace';

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** The record at `K` of `T`; `never` with a reader that has none there. */
type At<T, K extends PropertyKey> = K extends keyof T ? NonNullable<T[K]> : never;
/** `K` is every key of `T`. A reader without that record has nothing to miss. */
type Every<T, K> = [T] extends [never] ? true : Same<keyof T, K>;

type Node = At<SliceJSON, 'nodes'>[string];
type Edge = At<SliceJSON, 'edges'>[number];
type Absent = At<Node, 'absentReads'>;
type Outside = At<Node, 'outsideInputs'>;

// one closed list for each reader the package accepts: no arbitrary future key is admitted
type FirstKeys = 'stageId' | 'stageName' | 'keysWritten' | 'depth' | 'incompleteSources' | 'preRunReads' | 'preRunBase' | 'preRunView';
type OutsideKeys = FirstKeys | 'outsideInputs' | 'outsideInputGap';
type AbsentKeys = OutsideKeys | 'absentReads';

const root: Same<keyof SliceJSON, 'key' | 'before' | 'missing' | 'keysReadKind' | 'readsCoverage' | 'writerId' | 'nodes' | 'edges' | 'truncated' | 'notes'> = true;
const node: Same<keyof Node, FirstKeys> extends true ? true : Same<keyof Node, OutsideKeys> extends true ? true : Same<keyof Node, AbsentKeys> = true;
const edge: Same<keyof Edge, 'from' | 'to' | 'kind' | 'key' | 'weight' | 'basis' | 'overlap' | 'builtOn'> = true;
// …and the records `sliceLimits` copies field by field
const cut: Every<At<SliceJSON, 'truncated'>, 'byDepth' | 'byNodes'> = true;
const coverage: Every<At<SliceJSON, 'readsCoverage'>, 'steps' | 'stepsWithReads'> = true;
const note: Every<At<SliceJSON, 'notes'>[number], 'code' | 'detail'> = true;
const read: Every<At<Node, 'preRunReads'>, 'code' | 'keys'> = true;
const base: Every<At<Node, 'preRunBase'>, 'code' | 'keys'> = true;
const view: Every<At<Node, 'preRunView'>, 'code' | 'keys'> = true;
const absent: Every<Absent, 'keys' | 'elsewhere' | 'moreElsewhere'> = true;
const elsewhere: Every<At<Absent, 'elsewhere'>[number], 'key' | 'path' | 'writer'> = true;
const outside: Every<Outside, 'declared' | 'call'> = true;
const call: Every<At<Outside, 'call'>, 'targets' | 'incomplete'> = true;

/** `true` for each list. The check is that this file compiles. */
export const READER_SHAPE = { root, node, edge, cut, coverage, note, read, base, view, absent, elsewhere, outside, call };
