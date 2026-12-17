import { type EmissionKind, voiceOf, ENCODING_KIND } from '../../../links/index.js';
import type { LiveSession } from '../state.js';
import { probeCapability } from '../actions/capabilities.js';

/** What a view offers to be acted on, the one answer `overview().views` and `viewActsNow` give. */
export function voiceFacts(session: LiveSession, cap: ReturnType<typeof probeCapability>, picture: boolean): { selectionKinds: EmissionKind[]; canProbe: boolean } {
  return {
    // the same voice the act door and the offers use — never a second answer to "what can this view emit"
    selectionKinds: voiceOf(cap, { picture }).filter((k): k is EmissionKind => k !== ENCODING_KIND),
    canProbe: !picture && (cap?.canProbe ?? true),
  };
}
