import {
  type Ground,
  type Judged,
  MAX_TREE_DEPTH,
  refuse,
  MAX_TREE_NODES,
  isRecord,
  showValue,
  columnOn,
  FORMS,
  NODE_KEYS,
} from './ground.js';
import type { DeriveType } from '../types.js';
import { epochDayOf } from '../dates.js';
import { RESERVED_OPS, opOf, OP_NAMES, type Op, wantAt } from '../ops.js';
import { judgeWord, mismatch, agreedOn, judgeCalendar, yieldOf } from './operation.js';

export function judgeNode(value: unknown, ground: Ground, depth: number): Judged {
  if (depth > MAX_TREE_DEPTH) {
    refuse(`this tree nests more than ${String(MAX_TREE_DEPTH)} deep — a column nobody can read back is a column nobody can check`);
  }
  ground.nodes += 1;
  if (ground.nodes > MAX_TREE_NODES) {
    refuse(`this tree has more than ${String(MAX_TREE_NODES)} nodes in it — a column nobody can read back is a column nobody can check`);
  }
  if (!isRecord(value)) refuse(`a node of a derived column is one of {col}, {lit} or {op, args}, and this one is ${showValue(value)}`);
  if ('param' in value) refuse('named parameters are reserved and not built — a column reads its table, and everything else it needs is written down in it');
  // WHY refused rather than read as the first form found: the judge is the one door, so the shape it
  // settles must be the shape every later walk reads — and the walks dispatch on different keys first.
  const forms = FORMS.filter((key) => key in value);
  if (forms.length > 1) refuse(`a node of a derived column is one of {col}, {lit} or {op, args}, and this one names ${forms.join(' and ')} at once`);
  // WHY refused and not dropped, the same law the declaration door keeps: a typo'd key would otherwise
  // turn a refusal into a silent success, and `judgeDerivedColumn` mints `expr` from these very bytes.
  const form = forms[0];
  if (form !== undefined) {
    const allowed = NODE_KEYS[form]!;
    const stray = Object.keys(value).find((key) => !allowed.includes(key));
    if (stray !== undefined) refuse(`a {${form}} node names ${allowed.join(', ')}, and this one also names "${stray}"`);
  }
  if ('col' in value) return judgeCol(value, ground);
  if ('lit' in value) return judgeLit(value);
  if ('op' in value) return judgeOp(value, ground, depth);
  refuse(`a node of a derived column is one of {col}, {lit} or {op, args}, and this one is ${showValue(value)}`);
}

function judgeCol(node: Record<string, unknown>, ground: Ground): Judged {
  const name = node['col'];
  if (typeof name !== 'string') refuse(`a {col} node names its column with a string, and this one names ${showValue(name)}`);
  const type = typeOf(name, ground);
  if (!ground.reads.includes(name)) ground.reads.push(name);
  // Read outside every reducer, this column can change from row to row within a
  // group — which is the whole of what tells a row column from an aggregate.
  if (!ground.folded && !ground.loose.includes(name)) ground.loose.push(name);
  return type;
}

/** The type of one column of the table, refusing the two ways there is not one. */
function typeOf(name: string, ground: Ground): DeriveType | 'open' {
  const type = columnOn(ground, name);
  if (type === undefined) refuse(`${ground.subject} reads "${name}", which table "${ground.table}" does not have — ${ground.has}`);
  // WHY refused rather than read: `unknown` is what the engine says when it could not tell, and a
  // column built on a type nobody can name is a column whose refusals would arrive one row at a time.
  if (type === 'unknown') refuse(`${ground.subject} reads "${name}", which table "${ground.table}" holds as unknown — a derived column reads columns whose type is known`);
  return type;
}

function judgeLit(node: Record<string, unknown>): Judged {
  const value = node['lit'];
  if (value === null) return 'absent';
  if (typeof value === 'boolean') return 'boolean';
  // WHY a date and not a string: there is no date literal FORM, so ISO text is the only way to write a
  // date down — and a grammar in which no date constant can be written is a grammar with no date ops.
  if (typeof value === 'string') return epochDayOf(value) === null ? 'string' : 'date';
  // A literal that is not a finite number is not a value a column can hold — and `Infinity` is not something a log can carry.
  if (typeof value === 'number' && Number.isFinite(value)) return 'number';
  refuse(`a {lit} node holds a number, a string, a boolean or null, and this one holds ${showValue(value)}`);
}

/** One judged argument, kept for the agreement check that runs once the whole list is walked. */
export interface Agreeing {
  readonly type: Judged;
  readonly node: unknown;
}

function judgeOp(node: Record<string, unknown>, ground: Ground, depth: number): Judged {
  const name = node['op'];
  if (typeof name !== 'string') refuse(`an {op} node names its op with a string, and this one names ${showValue(name)}`);
  const reserved = RESERVED_OPS[name];
  if (reserved !== undefined) refuse(`the op "${name}" is reserved: ${reserved}`);
  const op = opOf(name);
  if (op === undefined) refuse(`there is no op named "${name}" — the ops this version knows are ${OP_NAMES.join(', ')}`);
  const args: unknown = node['args'];
  if (!Array.isArray(args)) refuse(`the op "${name}" carries its arguments in a list, and this one carries ${showValue(args)}`);
  const count = args.length;
  if (count < op.least || count > op.most || (op.odd === true && count % 2 === 0)) {
    refuse(`the op "${name}" takes ${op.takes}, and it was given ${String(count)}`);
  }
  if (op.reduces === true) return judgeReducer(op, name, args, node['calendar'], ground, depth);
  return judgeArgs(op, name, args, node['calendar'], ground, depth);
}

/**
 * A reducer, and the three places it may not stand.
 *
 * Its ARGUMENT is judged as an ordinary row tree with reducing switched off —
 * which is both the nesting refusal and the reason `sum(if(cond, x, absent))`
 * is a legal SUMIF. The columns it reads are not `loose`: they are folded away
 * inside the group and cannot change the answer from row to row.
 */
function judgeReducer(op: Op, name: string, args: readonly unknown[], calendar: unknown, ground: Ground, depth: number): Judged {
  if (ground.noReduce !== null) refuse(`the op "${name}" folds many rows into one answer, and ${ground.noReduce}`);
  if (ground.folded) refuse(`the op "${name}" stands inside another reducer, and a reducer inside a reducer has no rows of its own to run over`);
  ground.reducers += 1;
  ground.folded = true;
  const type = judgeArgs(op, name, args, calendar, ground, depth);
  ground.folded = false;
  return type;
}

/** Every argument of an op, and then the type its row's rule says the whole thing has. */
function judgeArgs(op: Op, name: string, args: readonly unknown[], calendar: unknown, ground: Ground, depth: number): Judged {
  const count = args.length;
  const agreeing: Agreeing[] = [];
  for (let at = 0; at < count; at += 1) {
    const arg: unknown = args[at];
    const want = wantAt(op, at, count);
    if (want === 'unit' || want === 'target') {
      judgeWord(name, at, want, arg);
      continue;
    }
    const type = judgeNode(arg, ground, depth + 1);
    if (want === 'same' || want === 'ordered') agreeing.push({ type, node: arg });
    else if (want !== 'any' && type !== 'open' && type !== want) refuse(mismatch(name, at, want, arg, type));
  }
  // Every `same`/`ordered` position settles on ONE type — for `eq` and `lt` that is the whole check, and for `if` it is also the answer.
  const agreed = agreeing.length === 0 ? null : agreedOn(op, name, agreeing);
  judgeCalendar(calendar, op, name, args);
  // WHY the type is always there: every row whose `yields` is 'args' (if, case, coalesce, rowMin, rowMax,
  // min, max) has at least one `same`/`ordered` position that is always reached, so `agreedOn` ran and
  // either settled on a type or refused — and a `cast` whose target is not a target word was refused above.
  return yieldOf(op, args, agreed)!;
}
