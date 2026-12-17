import { type FrameView, bindersOf, channelsOfBinders } from './binders.js';
import type { MintedTable } from '../builtinAnalyses.js';
import { NOTHING_MINTED } from './guards.js';
import { isObject } from '../record.js';
import { judgeResolution } from './resolution.js';
import { resolutionOf, judgeChannelLaws } from './scales.js';

/**
 * Judge `encodings[i].frame`, when present — the frame's own laws, each one
 * sentence in `problems` (`../README.md`, "The frame", laws 7–10).
 *
 * `layersRaw` is the same declared list `validateLayers` judged (a malformed
 * layer was refused on its own line and is not judged again here); `data` is
 * the def's table map, which is where the COLUMN facts two sharing layers must
 * agree on are declared.
 */
export function validateFrame(raw: unknown, where: string, viewId: string, layersRaw: unknown, data: unknown, view: FrameView, problems: string[], minted: ReadonlyMap<string, MintedTable> = NOTHING_MINTED): void {
  if (raw === undefined) return;
  // a view that declared layers is judged against THEM (even if every one was refused on its own line); a view
  // with none is judged against ITSELF — one implicit layer, which is what makes `transform` legal on a plain chart
  const declared = Array.isArray(layersRaw) && layersRaw.length > 0;
  const binders = bindersOf(viewId, layersRaw, view);
  const layerless = !declared;
  if (!isObject(raw)) {
    problems.push(`${where}.frame, if present, must be an object mapping channel -> ${layerless ? '{ transform?: "linear" | "log" }' : '{ mode: "shared" | "independent" }'}`);
    return;
  }
  const channels = channelsOfBinders(binders);
  for (const [channel, decl] of Object.entries(raw)) {
    const at = `${where}.frame.${channel}`;
    // a resolution for a channel nothing can bind resolves nothing — and naming the channels is how a typo gets found.
    // Skipped where NOTHING names a channel: every declared layer was malformed, or the binder's own `channels`
    // was refused on its own line. An empty list names nobody, so the sentence would end mid-air.
    if (channels.length > 0 && !channels.includes(channel)) problems.push(`${at}: unknown channel — the ${layerless ? 'view binds' : 'layers bind'} ${channels.join(', ')}`);
    judgeResolution(at, decl, layerless, viewId, problems);
  }
  // the laws hold for every channel the frame RESOLVES — the ones it names AND the ones it defaults
  for (const channel of channels) {
    const resolution = resolutionOf(raw, channel, layerless);
    if (resolution === undefined) continue; // refused on its own line above; not refused again through its laws
    judgeChannelLaws(`${where}.frame.${channel}`, channel, resolution, binders, data, minted, problems);
  }
}
