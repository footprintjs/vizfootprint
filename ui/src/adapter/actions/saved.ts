import type { SessionView } from '../session/contract.js';
import type { ActionContext } from './context.js';

/**
 * The saved pictures, PROJECTED from the library's store — never derived from
 * the log. Both sources hand in the same records (`session.saved()`, or the
 * `saved` slice of `/api/state`), so this is one field-for-field copy: the
 * store's `id` is the identity a note's words link, and it must survive.
 * A record without an id or a condition list is not a picture this store could
 * have minted, so it is dropped rather than guessed at.
 */
/**
 * The two answers the saved-picture door gives, read STRUCTURALLY so one reader
 * serves the in-process session and the wire alike (`SaveSelectionResult` /
 * `ApplySavedResult`, or the same JSON off an endpoint).
 */
interface SavedAnswer {
  readonly ok?: boolean;
  readonly rejected?: string;
  readonly name?: string;
  readonly applied?: readonly unknown[];
  readonly cleared?: readonly unknown[];
  readonly refused?: readonly { readonly viewId: string; readonly rejected: string }[];
}

/** The sentence a refused saved-picture door gave. A refusal with no words is reported AS one — never dressed up as an explanation the session did not give. */
function refusalOf(r: SavedAnswer, door: string): string {
  return typeof r.rejected === 'string' && r.rejected.length > 0 ? r.rejected : `the ${door} was refused and the session gave no reason`;
}

/** A picture the state does not hold: forgotten, or on a dashboard this cockpit has moved off. */
function forgotten(savedId: string): string {
  return `no saved selection "${savedId}" is on screen — it may have been forgotten`;
}

type SavedActions = Pick<SessionView, 'saveSelection' | 'renameSaved' | 'applySaved'>;

export function savedActions(context: ActionContext): SavedActions {
  const { getState, source, as, cause, postSaved, afterAction } = context;

  return {
    async saveSelection(name, what = { live: 'all' }) {
      const trimmed = name.trim();
      if (trimmed.length === 0) return { ok: false, sentence: 'a saved selection needs a name' };
      const r: SavedAnswer = source.kind === 'session' ? source.session.saveSelection(trimmed, what, as) : ((await postSaved({ action: 'save', name: trimmed, source: what })) as SavedAnswer);
      await afterAction();
      return r.ok === true ? { ok: true } : { ok: false, sentence: refusalOf(r, 'save') };
    },

    async renameSaved(savedId, to) {
      const picture = getState().saved.find((c) => c.id === savedId);
      if (picture === undefined) return { ok: false, sentence: forgotten(savedId) };
      const next = to.trim();
      if (next.length === 0) return { ok: false, sentence: 'a saved selection needs a name' };
      const r: SavedAnswer = source.kind === 'session' ? source.session.renameSaved(picture.name, next, as) : ((await postSaved({ action: 'rename', from: picture.name, to: next })) as SavedAnswer);
      await afterAction();
      return r.ok === true ? { ok: true } : { ok: false, sentence: refusalOf(r, 'rename') };
    },

    async applySaved(savedId, opts = {}) {
      const picture = getState().saved.find((c) => c.id === savedId);
      if (picture === undefined) return { ok: false, sentence: forgotten(savedId) };
      const mode = opts.mode ?? 'replace';
      // no intent of our own: the session stamps "applied saved selection <name>" on every commit of the batch
      const r: SavedAnswer =
        source.kind === 'session'
          ? await Promise.resolve(source.session.applySaved(picture.name, cause(), { mode, as }))
          : ((await postSaved({ action: 'apply', name: picture.name, mode })) as SavedAnswer);
      await afterAction();
      if (r.ok !== true) return { ok: false, sentence: refusalOf(r, 'apply') };
      return { ok: true, name: r.name ?? picture.name, applied: (r.applied ?? []).length, cleared: (r.cleared ?? []).length, refused: r.refused ?? [] };
    },
  };
}
