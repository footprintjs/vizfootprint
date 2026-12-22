// Keep this lazy module on leaf imports. Importing a barrel here forces
// initialization code into the otherwise stateless screen adapter.
import { type DataProvider, type ColumnInfo, isRejection, type ColumnFacet } from '../../data/types.js';
import type { DataSourceDef, ViewDecl, DashboardRuntime } from '../types.js';
import type { EncodingProblem, Bindings } from '../../encoding/types.js';
import { lintEncodings, pageBindings } from '../../encoding/lint.js';
import { resolveFacet } from '../../encoding/facets.js';
import { layerSurfaceOf } from '../layer/surfaces.js';
import type { Dashboard } from './contract.js';
import type { ProseProblem } from '../../prose/types.js';
import { validateProseRecord } from '../../prose/validate.js';

/**
 * THE COLUMNS A LINT DOOR JUDGES AGAINST — the engine's when it can list them,
 * the DECLARATION's when it cannot, and nothing at all when neither speaks.
 *
 * The three doors above (`lint`, `lintProse`, `lintLayers`) each used to THROW
 * on a provider that could not list its columns, which breaks the law this
 * build door keeps everywhere else (`../wasmBackend.ts`, law 3;
 * `../declaredTable.ts`): **a landing that failed is a SENTENCE and a REFUSED
 * READ, never a throw that loses the tables that did land.** It was reachable
 * before act-filled tables existed — a SOURCE table whose guard-2 landing was
 * refused, named as the `defaultTable`, threw out of `lint()` on a def the
 * validator had just accepted — so the fix is here, once, for every table with
 * an unlistable provider rather than a third skip for one kind of them.
 *
 * WHY the DECLARATION is the middle answer, and not a refusal: it is the same
 * evidence guard 2 already judges a landing against. A def that names nine
 * columns for a table has said what that table is, and this door's own
 * neighbours already read a table's declared columns as `type: 'unknown'`
 * facets when they belong to a table other than the default one. So a binding
 * on a table whose rows have not arrived is judged against what the def
 * promised — which is the only reason an act-filled table's layer bindings are
 * judged at all, its `columns` being required at the def door
 * (`../actFilled.ts`) exactly so that this answer always exists.
 *
 * `unjudgeable` is the last arm and it is NOT silence: nothing to judge is not
 * "nothing wrong" (this door's own words), so the caller turns it into a
 * problem row per subject it was about to judge. It is reached only by a table
 * that declares no columns AND whose engine will not describe it — a stub
 * engine, a wasm landing that never opened.
 */
async function columnsToJudge(table: string, provider: DataProvider, decl: DataSourceDef): Promise<{ readonly columns: readonly ColumnInfo[] } | { readonly unjudgeable: string }> {
  const cols = await provider.columns(table);
  if (!isRejection(cols)) return { columns: cols };
  // the declared names, typed where the def types them — `'unknown'` is the honest
  // answer the encoding door already declines to judge (`../builtinAnalyses.ts` · `mintedBy`)
  const declared = Object.entries(decl.columns ?? {}).map(([name, column]) => ({ name, type: column.type ?? 'unknown' }) as ColumnInfo);
  if (declared.length > 0) return { columns: declared };
  return { unjudgeable: `the "${table}" provider cannot list its columns and the def declares none, so nothing was judged against it — ${cols.detail ?? cols.reason}` };
}

/**
 * THE ROWS FOR WHAT WAS NOT JUDGED — one per declared binding at an address
 * whose table would not describe itself, carrying the whole sentence.
 *
 * WHY one per BINDING and not one per door: every row in these lists names the
 * subject it is about (a view, a channel, a field), and a door-level row would
 * have to invent one — a table's name in a `viewId`, which is the category
 * error this library refuses everywhere else. A def that binds nothing has
 * nothing that was not judged, and says nothing.
 *
 * `severity: 'refused'` is the true one of the two: under the refuse policy a
 * binding nobody could judge does not stand. `rule: 'table'` because what
 * fired is about the TABLE, not about a channel requirement or a business rule.
 */
const unjudgedBindings = (viewId: string, initial: Readonly<Record<string, string>> | undefined, sentence: string): EncodingProblem[] =>
  Object.entries(initial ?? {}).map(([channel, field]) => ({ rule: 'table', viewId, channel, field, sentence, severity: 'refused' as const }));

/**
 * Every layer of every view, linted one at a time against the columns its own
 * table's provider lists — under the layer ADDRESS, so a problem names the layer.
 * WHY one call per layer: the FACETS that judge a binding are its own table's.
 * `page` is what its dashboard-scope rules read, and that spans every table.
 */
async function lintLayers(views: ReadonlyMap<string, ViewDecl>, providers: ReadonlyMap<string, DataProvider>, runtime: DashboardRuntime, page: Readonly<Record<string, Bindings>>): Promise<EncodingProblem[]> {
  const out: EncodingProblem[] = [];
  for (const view of views.values()) {
    for (const layer of view.layers ?? []) {
      const provider = providers.get(layer.table);
      // WHY a layer can have no provider: its table is one an ACT lands (`mintedTables`, ../builtinAnalyses.ts)
      // and no act has run at build. The def door already judged its fields against the act's declared column
      // list; there are no ROWS to judge until the act lands, and inventing an empty table here would refuse
      // every binding on a chart that is perfectly well declared.
      if (provider === undefined) continue;
      const surface = layerSurfaceOf(view.viewId, layer);
      // …and a layer whose table will not describe itself is judged against what the def DECLARES
      // for it (`columnsToJudge`), never thrown out of. That is what judges a layer on a table with
      // no carrier (`../actFilled.ts`, whose `columns` are required at the def door for exactly
      // this), and it is the same answer for a source table whose landing was refused.
      const judged = await columnsToJudge(layer.table, provider, runtime.def.data[layer.table]!);
      if ('unjudgeable' in judged) {
        out.push(...unjudgedBindings(surface.viewId, surface.initial, judged.unjudgeable));
        continue;
      }
      out.push(...lintEncodings({ views: [surface], facets: runtime.encoding.facetsOf(layer.table, judged.columns), page, rules: runtime.encoding.rules, ports: runtime.encoding.ports }));
    }
  }
  return out;
}

/** Lint reads the current providers, including every refresh since build. */
export function providerChecks(runtime: DashboardRuntime, providers: ReadonlyMap<string, DataProvider>): Pick<Dashboard, 'lint' | 'lintData' | 'lintProse'> {
  const { def, defaultTable, analyses, views, relations, keys } = runtime;
  return {
    lintProse: async () => {
      const judged = await columnsToJudge(defaultTable, providers.get(defaultTable)!, def.data[defaultTable]!);
      const problems: ProseProblem[] = [];
      if ('unjudgeable' in judged) {
        // one row per RECORD, on the same reasoning `unjudgedBindings` is per binding: the
        // subject is real, and a def with no prose has nothing that went unjudged
        for (const [viewId, slots] of runtime.prose) for (const slot of Object.keys(slots)) problems.push({ viewId, slot, rule: 'table', sentence: judged.unjudgeable });
        return problems;
      }
      const world = { columns: new Set(judged.columns.map((c) => c.name)), analyses: new Set(analyses.keys()), surfaced: new Set([...views.values()].filter((v) => v.encoding !== undefined).map((v) => v.viewId)), tables: Object.keys(def.data) };
      for (const [viewId, slots] of runtime.prose) for (const [slot, record] of Object.entries(slots)) problems.push(...validateProseRecord(viewId, slot, record, world));
      return problems;
    },
    lintData: async () => {
      const out: string[] = [];
      for (const [table, key] of Object.entries(keys)) {
        // A TABLE WITH NO CARRIER IS NOT LINTED HERE, and the reason is at the DEF DOOR:
        // an act-filled table must declare its `columns` (`../actFilled.ts`), and a `key`
        // is judged against declared columns there — so this question is already answered,
        // with nothing deferred. That is what makes the skip correct rather than
        // convenient: what this door exists for is a declaration judged against the REAL
        // DATA, and judging a declaration against ITSELF is not a check. (The corrected
        // reason: the arrived-columns guard does NOT own this question — it judges whether
        // the rows are this table at all, never whether the key column arrived.)
        if (def.data[table]!.filledBy !== undefined) continue;
        const cols = await providers.get(table)!.columns(table);
        if (isRejection(cols)) {
          out.push(`data["${table}"].key "${key}": the engine cannot list this table's columns — ${cols.detail ?? cols.reason}`);
          continue;
        }
        // a level is judged where the key is: `levels` needs a `key`, so every table that declares levels is in this loop
        const named = [['key', key], ...(def.data[table]!.levels ?? []).map((level) => ['levels', level])];
        for (const [what, name] of named) {
          if (!cols.some((c) => c.name === name)) out.push(`data["${table}"].${what} "${name}" names no column of the table — the columns are ${cols.map((c) => c.name).join(', ')}`);
        }
      }
      // law 2's other half: a source column the def door could not judge (its table declares no `columns`) is judged here, against the engine — every relation, the way every key is
      for (const [i, { from }] of relations.entries()) {
        // the same skip for the same reason, one law along: `relations[].from.column` is
        // judged at the def door against declared columns, and an act-filled table always
        // declares them (`../relations.ts` · `judgeFrom` defers ONLY when a table declares none)
        if (def.data[from.table]!.filledBy !== undefined) continue;
        const cols = await providers.get(from.table)!.columns(from.table);
        if (isRejection(cols)) {
          out.push(`relations[${i}].from.column "${from.column}": the engine cannot list this table's columns — ${cols.detail ?? cols.reason}`);
          continue;
        }
        if (!cols.some((c) => c.name === from.column)) out.push(`relations[${i}].from.column "${from.column}" names no column of "${from.table}" — the columns are ${cols.map((c) => c.name).join(', ')}`);
      }
      return out;
    },
    lint: async () => {
      const judged = await columnsToJudge(defaultTable, providers.get(defaultTable)!, def.data[defaultTable]!);
      const surfaces = [...views.values()].flatMap((v) => (v.encoding !== undefined ? [v.encoding] : []));
      // a `dashboard`-scope rule means anywhere on the page: every view's bindings and every layer's, so a
      // never-together pair cannot hide across the frame/layer boundary (src/def/README.md, "Layers", law 5)
      const page = pageBindings([...surfaces, ...[...views.values()].flatMap((v) => (v.layers ?? []).map((l) => layerSurfaceOf(v.viewId, l)))]);
      if ('unjudgeable' in judged) {
        // NOTHING TO JUDGE THE PAGE AGAINST, and nothing to judge is not "nothing wrong": a row
        // per binding that went unjudged, never a throw — and the LAYERS are still judged, each
        // against its own table, which may describe itself perfectly well. The throw this
        // replaces lost them along with everything else.
        return [...surfaces.flatMap((surface) => unjudgedBindings(surface.viewId, surface.initial, judged.unjudgeable)), ...(await lintLayers(views, providers, runtime, page))];
      }
      const cols = judged.columns;
      // the same union the build door judges: the default table's real columns, plus every
      // field a view binds or another table declares — typed by that table when it declares
      // it, `unknown` otherwise (a view may read another table; the session's single default
      // table is a known limit, and lint must not call that a missing column)
      const known = new Set(cols.map((c) => c.name));
      const extra: ColumnFacet[] = [];
      for (const [table, source] of Object.entries(def.data)) {
        if (table === defaultTable) continue;
        for (const name of Object.keys(source.columns ?? {})) {
          if (!known.has(name)) {
            known.add(name);
            extra.push(resolveFacet({ name, type: 'unknown' }, source));
          }
        }
      }
      for (const surface of surfaces) {
        for (const name of Object.values(surface.initial ?? {})) {
          if (!known.has(name)) {
            known.add(name);
            extra.push({ field: name, type: 'unknown' });
          }
        }
      }
      const viewProblems = lintEncodings({
        views: surfaces,
        facets: [...runtime.encoding.facetsOf(defaultTable, cols), ...extra],
        page,
        rules: runtime.encoding.rules,
        ports: runtime.encoding.ports,
      });
      // a layer is judged against ITS table's real columns — the `unknown` fudge above is for a view with no layers,
      // whose reads of another table the single default table cannot name (src/def/layers.ts)
      return [...viewProblems, ...(await lintLayers(views, providers, runtime, page))];
    },
  };
}
