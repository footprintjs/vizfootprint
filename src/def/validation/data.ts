import type { HostDeclarations } from '../hostLocator/admission.js';
import { isObject } from '../record.js';
import { holdsLayerMarker } from '../layerAddress.js';
import { markerRefusal } from '../layers.js';
import { validateSourceDecl, validateResourceDecl } from './carriers.js';
import { validateGrain } from './grains.js';
import { validateAbsence } from './absence.js';
import { validateColumnDecls } from '../../encoding/index.js';
import { absenceFieldsOf, judgeAbsenceKept, facetSourceOf } from './facets.js';
import { validateActFilled } from '../actFilled.js';
import type { Kinds } from '../builtinAnalyses.js';
import { validateLevels } from './levels.js';

const ENGINES = new Set(['memory', 'wasm', 'server', 'auto']);

export function validateData(def: Record<string, unknown>, problems: string[], kinds: Kinds, admitted?: HostDeclarations): void {
  // Absence columns declared by any table — the encodings pass refuses them on numeric channels.
  const absenceFields = new Set<string>();
  // ── data (required) ──
  if (!isObject(def.data)) {
    problems.push('data must be an object mapping table name -> { rows | csv | source }');
  } else if (Object.keys(def.data).length === 0) {
    problems.push('data must declare at least one table');
  } else {
    for (const [table, src] of Object.entries(def.data)) {
      // a reserved marker: a layer address `viewId~layerId` names the layer's table through the split, so no table may wear it
      if (holdsLayerMarker(table)) problems.push(`data["${table}"]: ${markerRefusal('a table name', table)}`);
      if (!isObject(src)) {
        problems.push(`data["${table}"] must be an object { rows | csv, engine? }`);
        continue;
      }
      const hasRows = src.rows !== undefined;
      const hasCsv = src.csv !== undefined;
      const hasSource = src.source !== undefined;
      // …and the fourth way rows arrive, with no carrier at all: an ACT fills them
      // (`../actFilled.ts`). It joins the ONE exclusivity sentence rather than getting
      // a pairing rule of its own — a table's rows come from one place, and one owner
      // says so. Its own laws (the act is declared, its channel is `table`, it fills
      // at most one table) are judged by `validateActFilled` below.
      const hasFilledBy = src.filledBy !== undefined;
      if ([hasRows, hasCsv, hasSource, hasFilledBy].filter(Boolean).length > 1) problems.push(`data["${table}"] must set only one of rows, csv, source, filledBy`);
      if (!hasRows && !hasCsv && !hasSource && !hasFilledBy) problems.push(`data["${table}"] must set rows, csv, source, or filledBy`);
      if (hasSource) {
        validateSourceDecl(src.source, `data["${table}"].source`, problems, admitted);
        // THE RULING (../README.md, "A source table and the wasm engine"): a source's
        // bytes have to land in an engine that can RECEIVE them, and two can —
        // `memory` materialises them in this process, `wasm` lands them in the SQL
        // backend (an await, so `buildDashboardAsync` only). `server` cannot be
        // handed bytes at all, and `auto` would route real fetched rows on an
        // unmeasured threshold; both are refused here rather than left to fetch
        // bytes that nothing loads.
        if (src.engine !== undefined && src.engine !== 'memory' && src.engine !== 'wasm') {
          problems.push(`data["${table}"] sets engine "${String(src.engine)}" with a source; a source's rows are loaded into the engine that reads them, so a source table declares "memory" (materialised in this process) or "wasm" (landed in the SQL backend by buildDashboardAsync) — or no engine at all`);
        }
        // TWO THINGS A `growing` SOURCE OWES, judged here because both are facts about the
        // TABLE rather than about the source tags, and both are what make the extent honest.
        if (isObject(src.source) && src.source.arrival === 'growing') {
          // ONE: a row key. "The delta is always added" is exactly the claim a key is needed
          // to CHECK — without one a re-read is `replaced` and nothing can be told apart
          // (`../../data/delta.ts`), so the declaration could never be falsified.
          if (src.key === undefined) {
            problems.push(`data["${table}"].source.arrival is "growing", so data["${table}"].key must name the row identity column — without one a re-reading is "replaced" and nothing could tell an added row from a changed one`);
          }
          // TWO: the memory engine. A number read behind the cursor is read over the extent
          // the commit named, and only the memory engine can bound a read to it today
          // (`../../data/types.ts` · EvaluateOptions.extent); the wasm engine refuses the bound
          // in words rather than answering over every row it holds.
          if (src.engine !== undefined && src.engine !== 'memory') {
            problems.push(`data["${table}"].source.arrival is "growing" on engine "${String(src.engine)}"; a number behind the cursor is read over the extent its commit named, and only the memory engine can bound a read to an extent — declare "memory", or no engine at all`);
          }
        }
      }
      if (src.key !== undefined) {
        if (typeof src.key !== 'string' || src.key.length === 0) problems.push(`data["${table}"].key must be a column name`);
        // WHY: own keys only — `in` would let "toString" or "constructor" through the door as a declared column
        else if (isObject(src.columns) && !Object.prototype.hasOwnProperty.call(src.columns, src.key)) problems.push(`data["${table}"].key "${src.key}" is not a declared column`);
      }
      if (hasRows && !Array.isArray(src.rows)) problems.push(`data["${table}"].rows must be an array`);
      if (hasCsv && typeof src.csv !== 'string') problems.push(`data["${table}"].csv must be a string`);
      if (src.engine !== undefined && !ENGINES.has(src.engine as string)) {
        problems.push(`data["${table}"].engine must be one of memory|wasm|server|auto`);
      }
      if (src.layout !== undefined && src.layout !== 'row' && src.layout !== 'column') {
        problems.push(`data["${table}"].layout, if present, must be "row" | "column"`);
      }
      if (src.grain !== undefined) validateGrain(src.grain, `data["${table}"].grain`, problems);
      // The declared column names, when the table declares any — a `governs` entry and a level may only name one of them.
      const declaredColumns = isObject(src.columns) ? new Set(Object.keys(src.columns)) : undefined;
      validateLevels(table, src, declaredColumns, problems);
      if (src.absence !== undefined) validateAbsence(src.absence, `data["${table}"].absence`, problems, absenceFields, declaredColumns);
      if (src.columns !== undefined) validateColumnDecls(src.columns, `data["${table}"].columns`, problems, absenceFieldsOf(src));
      if (Array.isArray(src.rows)) judgeAbsenceKept(src.rows, facetSourceOf(src), `data["${table}"]`, problems);
    }
  }

  // …and the act-filled declarations, judged as a GROUP: whether an act is
  // declared, what channel it lands and whether two tables are waiting on the
  // same one are questions about the def as a whole, not about one entry, so
  // they are asked once here rather than inside the loop above
  // (`../actFilled.ts`, the ONE owner of this declaration's laws).
  validateActFilled(def, problems, kinds);

  // ── resources (optional) — declared sources that are NOT tables ──
  if (def.resources !== undefined) {
    if (!isObject(def.resources)) {
      problems.push('resources, if present, must be an object mapping name -> { format, via, at?, options? }');
    } else {
      const tables = isObject(def.data) ? new Set(Object.keys(def.data)) : new Set<string>();
      for (const [name, decl] of Object.entries(def.resources)) {
        // the KEY first, for the reason an analysis id is judged first: this name is what a
        // person looks for on the overview and in a commit's stamp, and the empty string is not a name
        if (name.length === 0) {
          problems.push('resources[""]: a resource name must be a non-empty string');
          continue;
        }
        // ONE NAMESPACE PER QUESTION: a commit stamps table versions under `data` and resource
        // versions under `resources`, and the overview carries them as two maps — a name meaning
        // both would let a reader ask the wrong one and still get an answer
        if (tables.has(name)) {
          problems.push(`resources["${name}"] is also a declared table — one namespace per question: a resource is a declared source that is NOT a table, so it may not share a name with one`);
          continue;
        }
        validateResourceDecl(decl, `resources["${name}"]`, problems, admitted);
      }
    }
  }
}
