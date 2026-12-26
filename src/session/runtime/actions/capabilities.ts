import { type EmissionKind, voiceOf, impliedKinds } from '../../../links/index.js';
import { pictureSelectionRefusal } from '../../../def/pictures.js';
import type { GapCode, ViewSilence } from '../../types.js';
import type { LiveSession } from '../state.js';
import { sessionPlace, frameOf } from '../read/views.js';
import { tableNotHere } from './tables.js';

// ── capability resolution (R14 / R3) ─────────────────────────────────────────
export function probeCapability(session: LiveSession,
  viewId: string,
): { canProbe: boolean; encodings?: readonly EmissionKind[]; silentBecause?: string } | undefined {
  const adapter = session.adapters.get(viewId);
  if (adapter) return adapter.capabilities;
  const view = sessionPlace(session, viewId)?.view; // a layer answers with its view's capability — the frame's voice is the layers' voice
  if (view?.capability) {
    return {
      canProbe: view.capability.canProbe,
      ...(view.capability.encodings ? { encodings: view.capability.encodings } : {}),
      // the def's OWN words for being outside the grammar, carried un-reworded
      ...(view.capability.silentBecause !== undefined ? { silentBecause: view.capability.silentBecause } : {}),
    };
  }
  return undefined;
}

/**
 * WHY NO CLAUSE CAN BE ABOUT THIS VIEW, or nothing when one can.
 *
 * ONE owner of the derivation, so a host never makes it: a declared
 * `canProbe: false` IS an empty voice (`voiceOf` returns no kinds for it), so
 * the two facts a host used to read — no probe, no selection kinds — are one
 * fact, and this is where it is named. The words are the declaration's,
 * echoed only when it wrote any.
 */
export function silenceOf(session: LiveSession, cap: { canProbe: boolean; silentBecause?: string } | undefined, picture = false): ViewSilence | undefined {
  // a PICTURE view draws a declared resource, not rows (`../../../def/pictures.ts`): silent by what it is, whatever it declared
  if (picture) return { reason: 'picture', ...(cap?.silentBecause !== undefined ? { words: cap.silentBecause } : {}) };
  if (cap === undefined || cap.canProbe) return undefined;
  return { reason: 'declared', ...(cap.silentBecause !== undefined ? { words: cap.silentBecause } : {}) };
}

/**
 * Why a view cannot accept this probe HERE — the CODE it is refused under
 * and the sentence — or null when it can.
 *
 * Two refusals, deliberately two codes: what the view DECLARES is
 * `guard-failed` (a definition to re-read), and whether the table it draws
 * is here yet is `needs-act` (an act to perform). One door, so the three
 * probe paths cannot come to different conclusions.
 *
 * THE FRAME IS ITS LAYERS, judged FIRST: a gesture landed at an address that
 * reads no rows itself (`LinkView.frame` — a layered view with no view-level
 * `initial`; the MAP says so, `../../../def/layers.ts` · `readsOwnTable`, and
 * nothing is re-derived here) is refused in words naming the layers that
 * read for it. WHY refuse and not silently land: the address would hold a
 * clause no edge can carry (the default rule mints none into or out of a
 * frame) and no fold reads — a gesture the desk shows and nothing hears.
 * WHY `guard-failed` and not a new code: what refuses it is what the view
 * DECLARES (layers, and nothing bound at its own level) — a definition to
 * re-read, which is exactly this code's meaning; nothing about the cursor
 * or an act changes the answer. WHY before the capability: the frame's
 * voice is its layers' voice, so what it emits is moot at its own address,
 * and the layer list is the one repair that is true whatever kind was asked.
 *
 * `takesBack`: the act clears the pick in force (`../selection/takeBack.ts`), so it reads no table and none has to be here.
 */
export function probeGuard(session: LiveSession, viewId: string, kind: EmissionKind, takesBack = false): { readonly code: GapCode; readonly detail: string } | null {
  const refuse = (detail: string): { readonly code: GapCode; readonly detail: string } => ({ code: 'guard-failed', detail });
  const frame = frameOf(session, viewId);
  if (frame !== undefined) return refuse(`view "${viewId}" reads only through its layers — a gesture lands under one of them: ${frame.join(', ')}`);
  // A PICTURE has no rows, so no selection of any kind can be made on it — judged before any capability,
  // because no declaration (nor a mounted adapter's) can give it rows (`../../../def/pictures.ts`, the one owner of the words)
  if (sessionPlace(session, viewId)?.view?.picture !== undefined) return refuse(pictureSelectionRefusal(viewId));
  const cap = probeCapability(session, viewId);
  if (!cap) {
    // No capability declared → the ASSUMED voice, read from the one helper
    // that answers "what can this view emit" everywhere else (`voiceOf`), so
    // the act door and the offers can never say different things. Every kind
    // but the walk is assumed, exactly as before; a walk is declared, because
    // nothing about an undeclared view says it has an edge to walk.
    if (!voiceOf(undefined).includes(kind)) return refuse(`view "${viewId}" declares no capability, and a ${kind} selection is never assumed — declare encodings: ["${kind}"] on it`);
  } else if (!cap.canProbe) {
    return refuse(`view "${viewId}" declares no-probe capability`);
  } else if (cap.encodings !== undefined && !impliedKinds(cap.encodings).includes(kind)) {
    return refuse(`view "${viewId}" does not encode a ${kind} selection`);
  }
  return takesBack ? null : tableNotHere(session, viewId);
}
