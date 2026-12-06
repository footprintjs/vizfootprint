import { scaleKindOf } from 'vizfootprint/def';
import type { ResolvedChannel } from './types.js';

/** A channel the host folded a domain for — the only arm of `ResolvedChannel` that carries numbers. */
export type SharedChannel = Extract<ResolvedChannel, { readonly mode: 'shared' }>;

/** The resolution the host folded for a channel, when it was shared. */
export function sharedOn(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channel: string): SharedChannel | undefined {
  const resolved = frame?.[channel];
  return resolved !== undefined && resolved.mode === 'shared' ? resolved : undefined;
}

/** What the fold made of a shared channel's column (`scaleKindOf`, its one owner), or nothing where the channel was not shared. */
export function sharedScaleOf(frame: Readonly<Record<string, ResolvedChannel>> | undefined, channel: string): ReturnType<typeof scaleKindOf> | undefined {
  const folded = sharedOn(frame, channel);
  return folded && scaleKindOf(folded);
}
