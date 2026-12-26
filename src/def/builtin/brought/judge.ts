import { OUTPUT_CHANNELS } from '../../../analysis/types.js';
import { isObject } from '../../record.js';
import { OPTION_TYPES } from '../spec.js';

/**
 * Judge the kinds of calculation that a page hands to a door, before anything asks them. TypeScript has seen most of it, and a page
 * in plain JavaScript has no TypeScript. One sentence for each problem, and it never throws.
 */
export function judgeBrought(analyses: unknown, problems: string[]): void {
  if (!Array.isArray(analyses)) {
    problems.push('options.analyses must be a list of kinds of calculation');
    return;
  }
  const names = new Set<string>();
  analyses.forEach((kind: unknown, at) => {
    const where = `options.analyses[${at}]`;
    if (!isObject(kind)) {
      problems.push(`${where} must be a kind of calculation, an object with ${ASKED.join(', ')}`);
      return;
    }
    const name = kind['builtin'];
    if (typeof name !== 'string' || name.length === 0) problems.push(`${where}.builtin must be a name, the word that its records carry`);
    else if (names.has(name)) problems.push(`${where}.builtin "${name}" is there twice: one name has one kind`);
    else names.add(name);
    judgeParts(kind, where, problems);
  });
}

const ASKED = ['builtin', 'lands', 'takes', 'reads', 'make'];

function judgeParts(kind: Record<string, unknown>, where: string, problems: string[]): void {
  const { lands, takes } = kind;
  if (!oneOf(OUTPUT_CHANNELS, lands)) problems.push(`${where}.lands must be the channel of its answer, one of ${OUTPUT_CHANNELS.join(', ')}`);
  if (!isObject(takes)) problems.push(`${where}.takes must say which options its records have, as { required, optional }`);
  else for (const part of ['required', 'optional']) judgeOptionsOf(takes[part], `${where}.takes.${part}`, problems);
  for (const part of lands === 'columns' ? ['reads', 'make', 'names'] : ['reads', 'make']) {
    if (typeof kind[part] !== 'function') problems.push(`${where}.${part} must be a function${part === 'names' ? ', as it lands columns: which of them does a record name?' : ''}`);
  }
}

function judgeOptionsOf(options: unknown, where: string, problems: string[]): void {
  if (!isObject(options)) {
    problems.push(`${where} must be an object, empty where there are none`);
    return;
  }
  for (const [name, type] of Object.entries(options)) {
    if (!oneOf(OPTION_TYPES, type)) problems.push(`${where}.${name} must say what the option is, one of ${OPTION_TYPES.join(', ')}`);
  }
}

const oneOf = (words: readonly string[], word: unknown): boolean => typeof word === 'string' && words.includes(word);
