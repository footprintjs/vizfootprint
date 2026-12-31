/**
 * THE SAME RECORD: how the column "the agent can do it" compares what the agent's calls leave
 * with what the person's gesture leaves. The two are compared whole, field by field at every
 * depth. Two things differ by nature and are compared by presence only: who acted and when.
 * A request's label (`correlationId`) is minted fresh, so it is compared by which steps share one.
 * One more is allowed on the agent's side alone: a field the library demands only of an agent
 * (`AGENT_ONLY`). Nothing else is set aside, and a field the person's side holds that the
 * agent's does not is never allowed.
 */

/**
 * Fields the agent's side may hold and the person's not, each with its reason. Keep it short:
 * a field goes here only when the library refuses an agent's call without it and asks it of no
 * person, so that the agent cannot leave the person's record exactly.
 */
export const AGENT_ONLY: Readonly<Record<string, string>> = {
  // the library refuses an agent's words that state no basis ("written by an agent and states no basis") and asks none of a person
  basis: 'what an agent\'s words rest on, which the library demands of an agent only',
  // a host marks an agent's calls as steps of one request through its call context, which always names the call (`VizToolCallContext`)
  agentCall: 'the tool call that made the act, which only an act made through a tool call has',
  // what an analysis lands answers for who declared it, so a commit says so where an agent ran what no agent declared (`AnalysisAct.declaredBy`)
  declaredBy: 'whose analysis the agent ran, which a person\'s run of the same one need not say',
};

/** Fields that name who acted. Both sides must hold the field; the name in it differs by nature. */
const WHO = new Set(['requestedBy', 'computedBy', 'by', 'editedBy', 'authoredBy', 'author']);
/** A read position: a token over the whole answer, so it differs whenever who acted differs. */
const READ_POSITION = 'asOf';
/** The record's label for the steps of one request: compared by which steps share one, in order of first use (`label 1`, `label 2`). */
const LABEL = 'correlationId';
const ISO_TIME = /^\d{4}-\d\d-\d\dT/;
/** The two actors' names inside a value or a key (an annotation's own lane, a proposed chart's author), made one. */
const anyone = (text: string): string => text.replace(/\b(agent|user)\b/g, 'who');

/**
 * A value with who acted and when made the same on both sides: the value of a who field becomes
 * `who`, a time or a read position becomes `when`, and the actors' names become `who`. The
 * fields stay where they are, so that a missing one is still missing.
 */
export function masked(value: unknown, key = '', labels = new Map<string, string>()): unknown {
  if (WHO.has(key)) return 'who';
  // a label is minted fresh for each request, so its value differs by nature; what must agree is which steps share one
  if (key === LABEL && typeof value === 'string') {
    if (!labels.has(value)) labels.set(value, `label ${String(labels.size + 1)}`);
    return labels.get(value);
  }
  if (key === READ_POSITION || (typeof value === 'string' && ISO_TIME.test(value))) return 'when';
  if (typeof value === 'string') return anyone(value);
  if (Array.isArray(value)) return value.map((inner) => masked(inner, '', labels));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([inner, v]) => [anyone(inner), masked(v, inner, labels)]));
  return value;
}

export interface RecordDifference {
  /** What the person's side holds and the agent's does not, or holds otherwise: each a path such as `commits.cause.replayedFrom`. */
  readonly missing: readonly string[];
  /** What the agent's side holds beyond the person's and beyond `AGENT_ONLY`: each a path. */
  readonly extra: readonly string[];
  /** The fields of `AGENT_ONLY` the agent's side holds and the person's does not. */
  readonly allowed: readonly string[];
  /** Each place one of them is, with the record that holds it on each side, so that the two can be read. */
  readonly allowedAt: readonly { readonly path: string; readonly person: unknown; readonly agent: unknown }[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const join = (path: string, key: string): string => (path === '' ? key : `${path}.${key}`);

/**
 * Where the agent's side departs from the person's. Both are already `masked`. A path names the
 * fields from the top, without the place in a list (`commits.cause.revertOf`).
 */
export function compareRecords(person: unknown, agent: unknown): RecordDifference {
  const missing = new Set<string>();
  const extra = new Set<string>();
  const allowed = new Set<string>();
  const allowedAt = new Map<string, { path: string; person: unknown; agent: unknown }>();
  const walk = (a: unknown, b: unknown, path: string): void => {
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if (i >= b.length) missing.add(`${path} (${String(a.length)} against ${String(b.length)})`);
        else if (i >= a.length) extra.add(`${path} (${String(a.length)} against ${String(b.length)})`);
        else walk(a[i], b[i], path);
      }
      return;
    }
    if (isRecord(a) && isRecord(b)) {
      for (const key of Object.keys(a)) {
        if (key in b) walk(a[key], b[key], join(path, key));
        else missing.add(join(path, key));
      }
      for (const key of Object.keys(b)) {
        if (key in a) continue;
        if (key in AGENT_ONLY) {
          allowed.add(key);
          if (!allowedAt.has(path)) allowedAt.set(path, { path, person: a, agent: b });
        } else extra.add(join(path, key));
      }
      return;
    }
    if (JSON.stringify(a) !== JSON.stringify(b)) missing.add(path);
  };
  walk(person, agent, '');
  return { missing: [...missing], extra: [...extra], allowed: [...allowed], allowedAt: [...allowedAt.values()] };
}
