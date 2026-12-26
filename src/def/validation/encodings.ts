import { tablesMintedBy, type Kinds } from '../builtinAnalyses.js';
import { type DeclaredVoice, validateLayers, validateFrame, validateDeclaredGestures, layerSurfacesOf } from '../layers.js';
import { isObject } from '../record.js';
import { ENCODINGS } from './actors.js';
import { ENCODING_SET_FIELD } from '../../branches/index.js';
import { validateFacet } from '../facet.js';
import { validateNotes } from '../notes.js';
import { validatePictures } from '../pictures.js';
import { wellFormedSurfaces, defColumns } from './surfaces.js';
import { validateProseDecls } from '../../prose/index.js';
import {
  validateEncodingRulesShape,
  resolveFacets,
  pageBindings,
  lintEncodings,
  type EncodingRules,
} from '../../encoding/index.js';
import { facetSourceOf } from './facets.js';

export function validateEncodings(def: Record<string, unknown>, problems: string[], defaultTableName: string | undefined, kinds: Kinds): void {
  // ── encodings (optional) — the `reencode` verb's per-view validation surface ──
  // The tables the declared ACTS land — read ONCE, off the declaration, and handed to every door below that
  // judges a table name or a field against a table's columns, so the two can never disagree (../README.md,
  // "Layers", law 2). An aggregate declares the table it lands and its whole column list; nothing new is declared.
  const minted = tablesMintedBy(def, kinds);
  // LAW 13's evidence: the DECLARED voice per view, with the ADDRESS an author fixes it at. Read off
  // `capabilities[]` — already refused for shape above, so a malformed entry contributes nothing — and
  // keyed by view, because the gesture law is judged where the MARKS are declared (just below) and the
  // sentence has to name the capability key instead.
  const declaredVoiceAt = new Map<string, DeclaredVoice>();
  if (Array.isArray(def.capabilities)) {
    def.capabilities.forEach((cap, i) => {
      if (!isObject(cap) || typeof cap.viewId !== 'string' || typeof cap.canProbe !== 'boolean') return;
      const encodings = Array.isArray(cap.encodings) && cap.encodings.every((e) => ENCODINGS.has(e as string)) ? (cap.encodings as string[]) : undefined;
      declaredVoiceAt.set(cap.viewId, { at: `capabilities[${i}].encodings`, canProbe: cap.canProbe, ...(encodings !== undefined ? { encodings } : {}) });
    });
  }
  if (def.encodings !== undefined) {
    if (!Array.isArray(def.encodings)) {
      problems.push('encodings, if present, must be an array of ViewEncodingDecl');
    } else {
      def.encodings.forEach((enc, i) => {
        if (!isObject(enc)) {
          problems.push(`encodings[${i}] must be an object`);
          return;
        }
        if (typeof enc.viewId !== 'string' || enc.viewId.length === 0) {
          problems.push(`encodings[${i}].viewId must be a non-empty string`);
        }
        if (typeof enc.chartKind !== 'string' || enc.chartKind.length === 0) {
          problems.push(`encodings[${i}].chartKind must be a non-empty string`);
        }
        if (
          !Array.isArray(enc.channels) ||
          enc.channels.length === 0 ||
          enc.channels.some((c) => typeof c !== 'string' || c.length === 0)
        ) {
          problems.push(`encodings[${i}].channels must be a non-empty array of non-empty strings`);
        } else if (enc.channels.includes(ENCODING_SET_FIELD)) {
          // the marker a binding-set commit carries in `field` — a real channel may never wear it
          problems.push(`encodings[${i}].channels may not name "${ENCODING_SET_FIELD}" — it is reserved for a binding set`);
        }
        if (enc.initial !== undefined && (!isObject(enc.initial) || Object.values(enc.initial).some((v) => typeof v !== 'string'))) {
          problems.push(`encodings[${i}].initial, if present, must be an object mapping channel -> field (strings)`);
        }
        // layers — a view over more than one table (src/def/layers.ts); absent on every view built before layers existed
        const encViewId = typeof enc.viewId === 'string' ? enc.viewId : String(enc.viewId);
        validateLayers(enc.layers, `encodings[${i}]`, encViewId, def.data, problems, minted);
        // the frame — per channel, how its scale is resolved across those layers AND what the axis itself is
        // (src/def/layers.ts, "the frame"): legal on ANY view, since a transform is not a resolution. A view with
        // no layers is judged as its own one implicit layer, which is what this last argument carries.
        validateFrame(enc.frame, `encodings[${i}]`, encViewId, enc.layers, def.data, { chartKind: enc.chartKind, channels: enc.channels, initial: enc.initial, table: defaultTableName }, problems, minted);
        // law 13 — a band is a range too: a DECLARED `interval` gesture the mark for this view will not
        // draw, judged against the scale kind the def itself settles for that mark's x (../layers.ts ·
        // `validateDeclaredGestures`, which says in its own words what this door cannot know)
        validateDeclaredGestures(encViewId, enc.layers, def.data, { chartKind: enc.chartKind, channels: enc.channels, initial: enc.initial, table: defaultTableName }, declaredVoiceAt.get(encViewId), problems, minted);
        validateFacet(enc, `encodings[${i}]`, problems);
        // notes on the chart — words on the frame's own axes, declared as data (../notes.ts, the one owner)
        validateNotes(enc, `encodings[${i}]`, problems);
      });
    }
  }

  // ── pictures (optional): a view that draws a declared resource as an image (../pictures.ts, the one owner) ──
  validatePictures(def, problems);

  // ── prose (optional): the prose plane — every slot a record; the laws judged with what the def alone knows (declared analyses; columns are the provider's) ──
  if (def.prose !== undefined && isObject(def.actors)) {
    const surfaced = new Set(Array.isArray(def.encodings) ? wellFormedSurfaces(def.encodings).map((s) => s.surface.viewId) : []);
    // a ref's claim names a declared table, or none on a def that declares one (`../../prose/claimDoor.ts`)
    const tables = isObject(def.data) ? { tables: Object.keys(def.data) } : {};
    validateProseDecls(def.prose, new Set(Object.keys(def.actors)), problems, { analyses: new Set(Object.keys(isObject(def.analyses) ? def.analyses : {})), surfaced, ...tables });
  }

  // ── encodingRules (optional): the encoding plane's rule set — shape here, meaning just below ──
  const ruleShapeProblems: string[] = [];
  if (def.encodingRules !== undefined) validateEncodingRulesShape(def.encodingRules, 'encodingRules', ruleShapeProblems);
  problems.push(...ruleShapeProblems);

  // ── the BUILD door: every declared initial binding judged by the one
  //    validator (src/encoding), with what the def alone can prove — declared
  //    roles and scales, the absence column, the business rules. Column TYPES
  //    are the provider's: `dashboard.lint()` judges them with the data, and
  //    the dispatch door judges every act. Ports are not here, so an initial
  //    binding that would need a coercer is refused: a def never STARTS coerced.
  if (ruleShapeProblems.length === 0 && Array.isArray(def.encodings) && isObject(def.data)) {
    const table = defaultTableName;
    const src = table !== undefined && isObject(def.data[table]) ? (def.data[table] as Record<string, unknown>) : undefined;
    const surfaces = wellFormedSurfaces(def.encodings);
    const facets = resolveFacets(defColumns(src, surfaces), facetSourceOf(src));
    const indexOf = new Map(surfaces.map((s) => [s.surface.viewId, s.index] as const));
    const layerSurfaces = layerSurfacesOf(def.encodings, def.data, minted);
    // a `dashboard`-scope rule means ANYWHERE on the page: every view's bindings and every layer's, side by side, so
    // the boundary between a frame and its layers is not a hole a never-together pair can hide in (../../def/README.md, "Layers", law 5)
    const page = pageBindings([...surfaces.map((s) => s.surface), ...layerSurfaces.map((l) => l.surface)]);
    for (const p of lintEncodings({ views: surfaces.map((s) => s.surface), facets, page, ...(def.encodingRules !== undefined ? { rules: def.encodingRules as EncodingRules } : {}) })) {
      problems.push(`encodings[${indexOf.get(p.viewId)}].initial.${p.channel}: ${p.sentence}`);
    }
    // ── the same door once per LAYER, against the layer's own table — never the default table.
    //    WHY one call per layer: the FACETS that judge a binding are its table's; the page-wide
    //    bindings above are what its dashboard-scope rules read, and they span every table.
    for (const { index, at, table: layerTable, surface, minted: lands } of layerSurfaces) {
      const layerSrc = isObject(def.data[layerTable]) ? (def.data[layerTable] as Record<string, unknown>) : undefined;
      // A MINTED table's columns ARE its act's declaration — `groupBy` in order, then the measures in
      // landing order — and that is the WHOLE list, so a field naming a column the act does not land is
      // refused right here. TYPED, too: the declaration already knows each one's type (`mintedTables`),
      // so a channel that needs a number meets a minted string AT THE DOOR instead of when the act runs.
      // A column the parent never declared stays `unknown`, which is exactly what `requirementFailure`
      // declines to judge — the same not-judged this door has always given it. What a minted column still
      // has no way to declare is FACETS: no role, no scale, no unit, because it has no `ColumnDecl`.
      // `dashboard.lint()` judges the landed table with its data.
      const layerFacets = lands !== undefined
        ? resolveFacets(lands.columns)
        : resolveFacets(defColumns(layerSrc, [{ surface }]), facetSourceOf(layerSrc));
      for (const p of lintEncodings({ views: [surface], facets: layerFacets, page, ...(def.encodingRules !== undefined ? { rules: def.encodingRules as EncodingRules } : {}) })) {
        problems.push(`encodings[${index}].layers[${at}].initial.${p.channel}: ${p.sentence}`);
      }
    }
  }
}
