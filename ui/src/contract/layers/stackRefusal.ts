import type { ResolvedChannel } from 'vizfootprint/def';
import { cellOf } from '../rowValues.js';
import { alikeRefusal, groupFieldOf, groupWords, readGroups } from '../../charts/groups/groups.js';
import type { FramedLayer } from './framed.js';
import { bandX, runXWords, sharedAxis, bandsOf } from './channels.js';
import { countOffAxisRefusal, countMixRefusal } from './counts.js';
import { layerRefusal, layerNamed } from './layerRefusal.js';
import { twoScalesRefusal } from './twoScales.js';

/**
 * WHAT A STACK MAY NOT BE, in words. Each of these is a picture that would be
 * DRAWN wrong rather than merely be empty, which is why it is refused instead
 * of attempted — and one sentence, not a list: the frame is refused, so the
 * next reason is the next thing the reader sees once this one is fixed.
 */
export function stackRefusal(framed: readonly FramedLayer[], frame: Readonly<Record<string, ResolvedChannel>> | undefined): string | null {
  const bands = framed.filter((f) => bandX(f, frame));
  const runs = framed.filter((f) => !bandX(f, frame));
  // A BAND AND A RUN CANNOT BE ONE X. A bar's slots carry no distance and a line's x
  // over a date or a number does; overlaid, the line's peak would sit over a band it
  // has nothing to do with. Which side a line or a point is on is its x COLUMN's
  // (`bandX`): a line whose x is categorical IS a band — its points sit at the slot
  // centres — so the refusal is only for the run it names, column and type included.
  if (bands.length > 0 && runs.length > 0) {
    const run = runs[0]!;
    return `layer "${run.layer.layerId}" draws its x as a run — ${runXWords(run, frame)} — over layer "${bands[0]!.layer.layerId}"'s bands; a ${run.kind} over bands must bind a category to x, or take a frame of its own.`;
  }
  // WHAT A LAYER CANNOT BE BY ITSELF, whatever stands beside it (`layerRefusal`, the list a view drawn
  // alone is judged by too)
  const alone = layerRefusal(framed, frame, frame?.y, layerNamed, ', or give it a frame of its own');
  if (alone !== null) return alone;
  const groups = groupsAcrossRefusal(framed);
  if (groups !== null) return groups;
  if (bands.length > 1) {
    // TWO BANDS LINE UP ONLY OFF ONE CATEGORY LIST. Without it each lays its slots
    // out from its own rows, and two tables with different values put "Formal"
    // over two different slots — the frame would draw a comparison nobody folded.
    if (bandsOf(sharedAxis(bands, frame, 'x')?.resolved) === undefined) {
      return `layers "${bands[0]!.layer.layerId}" and "${bands[1]!.layer.layerId}" both draw bands, and the frame folded no category list for them — each would order its slots by its own rows. Share their x channel as a categorical one, or give each a frame of its own.`;
    }
    // A MARK THAT ORDERS ITS SLOTS BY ITS OWN ROWS (a box plot reads no category list in this
    // version) cannot be the layer that lines up with another band; its adapter says why
    for (const f of bands) {
      const said = f.facts.refusals.sharedBand;
      if (said !== undefined) return said(`layer "${f.layer.layerId}"`, `layer "${bands.find((other) => other !== f)!.layer.layerId}"`);
    }
  }
  const line = colouredLineRefusal(framed);
  if (line !== null) return line;
  const count = countMixRefusal(framed, frame);
  if (count !== null) return count;
  // LAST, after the laws about who draws which axis: it speaks of a y axis that IS drawn, and a stack
  // those laws refuse (an x left to the layers, a third y) draws none
  return twoScalesRefusal(framed, frame) ?? countOffAxisRefusal(framed, frame);
}

/**
 * A split line with its default settings lays its legend INSIDE its own box, which moves its
 * plot top off every other layer's — the one thing a chart does to its own
 * margin that the frame cannot see. Refused rather than drawn a few pixels
 * high.
 */
function colouredLineRefusal(framed: readonly FramedLayer[]): string | null {
  for (const f of framed) {
    if (!f.facts.legendInBox) continue;
    const field = f.layer.encodings['color'];
    if (field === undefined) continue;
    const series = new Set(f.layer.rows.map((row) => String(cellOf(row, field))));
    if (series.size > 1) {
      return `layer "${f.layer.layerId}" is a ${f.kind} split into ${String(series.size)} series: its legend sits inside its own box and moves its plot top off the frame's. Draw one series per layer, or give it a frame of its own.`;
    }
  }
  return null;
}

/**
 * GROUPS ARE FRAME-WIDE: every grouped layer draws its groups in the frame's
 * one order and one set of colours, so the layers must agree on what a group
 * is. Two grouped layers bound to different columns would put two meanings in
 * one colour; values that print alike across layers (`1` in one, `"1"` in
 * another) would draw as one group, one hue, with no word. Both refuse the
 * frame in words, naming the layers.
 */
function groupsAcrossRefusal(framed: readonly FramedLayer[]): string | null {
  const grouped = framed.filter((f) => groupFieldOf(f.layer.encodings) !== undefined);
  if (grouped.length < 2) return null; // one grouped layer judges its own groups (`groupRefusal`)
  const layers = `layers ${groupWords(grouped.map((f) => `"${f.layer.layerId}"`))}`;
  const fields = [...new Set(grouped.map((f) => groupFieldOf(f.layer.encodings)!))];
  if (fields.length > 1) return `${layers} group by different columns (${groupWords(fields.map((field) => `"${field}"`))}) — one frame draws one set of groups, one colour each. Bind group to one column on every layer, or give each a frame of its own.`;
  const field = fields[0]!;
  const alike = alikeRefusal(readGroups(field, grouped.flatMap((f) => f.layer.rows.map((r) => cellOf(r, field)))), 'frame');
  return alike === undefined ? null : `across ${layers}: ${alike}`;
}
