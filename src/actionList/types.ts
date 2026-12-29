/** WHAT VIZ USES OF THE LIST that a page has made with FootTrail. The shapes are FootTrail's own, so there is one of each. */
import type { Action, Actions, Added, BeginOptions, Step } from 'foottrailjs';

export type { Action, Actor, ActorInput, Agent, BeginOptions, Call, Calls, Changes, Told } from 'foottrailjs';

/** The step that a call runs in: who asked, who said yes, and the word that something has landed. */
export type OwnStep = Pick<Step, 'by' | 'approved' | 'landed'>;

/** Viz adds to the list, tells it what happened without it, and says where the dashboard stands when the list looks. */
export interface ActionList extends Pick<Actions, 'listen'> {
  add(name: string, action: Action): Pick<Added, 'remove'>;
  begin(name: string, options: BeginOptions): Pick<Step, 'done'>;
}
