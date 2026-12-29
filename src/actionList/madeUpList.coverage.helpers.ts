/** A small stand-in for a list of FootTrail, for the tests beside it. It writes down what it is told, in the order it hears it, and hands in a yes without a question. */
import { formula } from '../calculations/index.js';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { joinActionList, type JoinActionListOptions } from './joinActionList.js';
import type { Action, ActionList, Actor, Changes, OwnStep, Told } from './types.js';

/** Somebody, without who says so: a stand-in does not ask for that. */
type Who = Omit<Actor, 'saidBy' | 'for'> & { readonly for?: Who };

export interface Entry {
  readonly action: string;
  readonly by: Who;
  readonly input: unknown;
  readonly approved?: Who;
  readonly changes: Changes;
}
/** What Viz puts into the list for a tool that acts, as far as the tests here ask for it. */
interface Added extends Pick<Action, 'does' | 'takes' | 'looks' | 'reads' | 'writes' | 'anyTime'> {
  check(question: { readonly input: unknown; readonly by: Who }): unknown;
  noted(input: unknown): unknown;
  run(input: unknown, step: Pick<OwnStep, 'landed'> & { readonly id: string } & { readonly by: Who; readonly approved?: Who }): Promise<unknown>;
  declined(input: unknown, who: Who): void;
  tells(answer: unknown): Told;
}

export function madeUpList() {
  const actions = new Map<string, Added>();
  const entries: Entry[] = [];
  /** The first line of a dashboard and its last one stand here, so that `entries` has only what happened in between. */
  const ends: Entry[] = [];
  let look: (() => void) | undefined;
  let made = 0;
  const list = {
    add(name: string, action: Added) {
      actions.set(name, action);
      return { remove: () => void actions.delete(name) };
    },
    begin: (action: string, { by, input, approved }: Pick<Entry, 'by' | 'input' | 'approved'>) => ({
      done: (changes: Changes) => void (action === 'joined' || action === 'left' ? ends : entries).push({ action, by, input, ...(approved && { approved }), changes }),
    }),
    /** It looks a last time when it stops, as a real one can. */
    listen(asked: () => void) {
      look = asked;
      return { heard: asked, stop: () => (asked(), (look = undefined)) };
    },
  } as unknown as ActionList;
  async function ask(name: string, input: unknown, by: Partial<Who> = {}, approved?: Who): Promise<Told> {
    look?.();
    const [action, actor] = [actions.get(name)!, { kind: 'agent', ...by } as const];
    const noted = action.noted(input);
    const landed = (changes: Changes): void => void entries.push({ action: name, by: actor, input: noted, ...(approved && { approved }), changes });
    return action.tells(await action.run(input, { id: `${name}#${++made}`, by: actor, ...(approved && { approved }), landed }));
  }
  return { list, ask, entries, ends, actions, listens: () => look !== undefined };
}

const DEF: DashboardDef = {
  data: { sales: { rows: [{ id: 'a', day: 'Mon', cups: 3 }, { id: 'b', day: 'Tue', cups: 5 }], key: 'id' } },
  defaultTable: 'sales',
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: ['bars', 'dots'].map((viewId) => ({ viewId, chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'day', y: 'cups' } })),
};
export const dashboard = () => buildDashboard(DEF, { analyses: [formula] });

/** A made-up list, and a dashboard that joined it. */
export function joined(options?: JoinActionListOptions, session = dashboard().createSession()) {
  const made = madeUpList();
  return { session, ...made, ...joinActionList(session, made.list, options) };
}

export const KIM = { kind: 'user', id: 'Kim' } as const;
export const TWICE = { analysisId: 'twice', def: { builtin: 'formula', table: 'sales', name: 'twice', expression: 'cups * 2' } } as const;
export const pick = (value: unknown, viewId = 'bars') => ({ verb: 'select', viewId, field: 'day', value }) as const;
/** A click of a person, straight on the chart. */
export const click = (value: unknown, viewId?: string) => ({ ...pick(value, viewId), cause: { requestedBy: 'user', computedBy: 'user', intent: 'a click' } }) as const;
