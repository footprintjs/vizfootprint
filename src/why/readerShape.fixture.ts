/**
 * THE READER'S SLICE, FIELD BY FIELD.
 *
 * `sliceLimits` (`./resolvers.ts`) reads the reader's JSON through a structural type, so a new
 * honesty field would be left out without an error. These lists are every key of the installed
 * reader's slice, node and edge. A reader that changes one stops this file compiling, and whoever
 * updates the list decides whether the new field is a limit.
 *
 * It is compiled twice: with the library, against the development reader, and against each pair
 * of `scripts/release/consumer/engines.mjs`. The development reader stays where it is, so on its
 * own it said nothing when a later one began to name the reads that found nothing.
 */
import type { SliceJSON } from 'foottrace';

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Node = NonNullable<SliceJSON['nodes']>[string];
type Edge = NonNullable<SliceJSON['edges']>[number];
/** What a node says of the reads that found nothing; `never` with a reader that says nothing of them. */
type AbsentOf<T> = 'absentReads' extends keyof T ? NonNullable<T['absentReads' & keyof T]> : never;

// one closed list for each reader the package accepts: no arbitrary future key is admitted
type FirstKeys = 'stageId' | 'stageName' | 'keysWritten' | 'depth' | 'incompleteSources' | 'preRunReads' | 'preRunBase' | 'preRunView';
type OutsideKeys = FirstKeys | 'outsideInputs' | 'outsideInputGap';
type AbsentKeys = OutsideKeys | 'absentReads';

const root: Same<keyof SliceJSON, 'key' | 'before' | 'missing' | 'keysReadKind' | 'readsCoverage' | 'writerId' | 'nodes' | 'edges' | 'truncated' | 'notes'> = true;
const node: Same<keyof Node, FirstKeys> extends true ? true : Same<keyof Node, OutsideKeys> extends true ? true : Same<keyof Node, AbsentKeys> = true;
const edge: Same<keyof Edge, 'from' | 'to' | 'kind' | 'key' | 'weight' | 'basis' | 'overlap' | 'builtOn'> = true;
// …and the objects `sliceLimits` copies field by field
const cut: Same<keyof NonNullable<SliceJSON['truncated']>, 'byDepth' | 'byNodes'> = true;
const coverage: Same<keyof NonNullable<SliceJSON['readsCoverage']>, 'steps' | 'stepsWithReads'> = true;
const absent: [AbsentOf<Node>] extends [never] ? true : Same<keyof AbsentOf<Node>, 'keys' | 'elsewhere' | 'moreElsewhere'> = true;

/** `true` for each list. The check is that this file compiles. */
export const READER_SHAPE = { root, node, edge, cut, coverage, absent };
