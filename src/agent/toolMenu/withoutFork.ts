/** `dispatch` WITHOUT ITS FORK, for a menu that takes a fork by its own name only. The words leave it out, and the schema too. */
import type { VizTool } from '../port.js';
import { DISPATCH_FORK_WORDS } from './descriptions.js';

interface DispatchParts {
  readonly verb: { readonly enum: readonly string[] };
  readonly fromCommitId: unknown;
}

export function withoutFork({ name, description, inputSchema }: VizTool): VizTool {
  const { fromCommitId: _ofAFork, verb, ...others } = inputSchema['properties'] as DispatchParts;
  const properties = { verb: { ...verb, enum: verb.enum.filter((each) => each !== 'fork') }, ...others };
  return { name, description: description.replace(DISPATCH_FORK_WORDS, ''), inputSchema: { ...inputSchema, properties } };
}
