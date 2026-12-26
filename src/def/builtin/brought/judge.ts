import { OUTPUT_CHANNELS, type OutputChannel } from '../../../analysis/types.js';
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
  // by its entries, which a hole in the list is one of
  for (const [at, kind] of (analyses as readonly unknown[]).entries()) {
    const where = `options.analyses[${at}]`;
    if (!isObject(kind)) {
      problems.push(`${where} must be a kind of calculation, an object with ${ASKED.join(', ')}`);
      continue;
    }
    const name = kind['builtin'];
    if (typeof name !== 'string' || name.length === 0) problems.push(`${where}.builtin must be a name, the word that its records carry`);
    else if (names.has(name)) problems.push(`${where}.builtin "${name}" is there twice: one name has one kind`);
    else names.add(name);
    judgeParts(kind, where, problems);
  }
}

const ASKED = ['builtin', 'lands', 'takes', 'reads', 'make'];
/** The parts that are questions, and that a kind may leave out. */
const MAY_ASK = ['columns', 'cuts', 'settled', 'tooLarge', 'madeOf'];
/** The parts that only a kind with an answer on this channel has something to say to. On another one, somebody would go by them all the same. */
const ONLY_FOR: Readonly<Record<string, OutputChannel>> = { names: 'columns', columns: 'columns', cuts: 'table' };

function judgeParts(kind: Record<string, unknown>, where: string, problems: string[]): void {
  const { lands, takes, ownTable, keepsAbsence } = kind;
  if (oneOf(OUTPUT_CHANNELS, lands)) judgeChannel(kind, lands as OutputChannel, where, problems);
  else problems.push(`${where}.lands must be the channel of its answer, one of ${OUTPUT_CHANNELS.join(', ')}`);
  if (!isObject(takes)) problems.push(`${where}.takes must say which options its records have, as { required, optional }`);
  else {
    for (const part of ['required', 'optional']) judgeOptionsOf(takes[part], `${where}.takes.${part}`, problems);
    judgeQuestion(takes['judge'], `${where}.takes.judge`, problems);
  }
  for (const part of ['reads', 'make']) if (typeof kind[part] !== 'function') problems.push(`${where}.${part} must be a function`);
  for (const part of MAY_ASK) judgeQuestion(kind[part], `${where}.${part}`, problems);
  if (ownTable !== undefined && (typeof ownTable !== 'string' || ownTable.length === 0)) problems.push(`${where}.ownTable, if present, must be the name of a table`);
  if (keepsAbsence !== undefined && keepsAbsence !== true) problems.push(`${where}.keepsAbsence, if present, must be true`);
}

function judgeChannel(kind: Record<string, unknown>, lands: OutputChannel, where: string, problems: string[]): void {
  if (lands === 'columns' && typeof kind['names'] !== 'function') problems.push(`${where}.names must be a function, as it lands columns: which of them does a record name?`);
  for (const [part, channel] of Object.entries(ONLY_FOR)) {
    if (channel !== lands && kind[part] !== undefined) problems.push(`${where}.${part} is for a kind that lands ${channel}, and this one lands ${lands}`);
  }
}

function judgeQuestion(part: unknown, where: string, problems: string[]): void {
  if (part !== undefined && typeof part !== 'function') problems.push(`${where}, if present, must be a function`);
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
