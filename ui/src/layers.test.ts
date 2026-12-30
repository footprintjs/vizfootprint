/**
 * THE FOUR LAYERS, CHECKED.
 *
 * theme → components ← door ← data logic. This file parses the source with the
 * TypeScript compiler and fails when a file crosses a layer in a way it can see
 * (rule 4, below the first three, fences the locate port from the page, and
 * rule 5 keeps the pointer its own entry):
 *
 *  1. DATA LOGIC (a file named `model.ts`) reaches no React, no component and
 *     no stylesheet — directly, or through any file it imports.
 *  2. A COMPONENT (`*.tsx`) imports no value from the adapter (`adapter/**`),
 *     from the library's own doors (`vizfootprint/*`) or from the package's
 *     root barrel. Types are fine. It gets data from its feature's door.
 *  3. No source file outside `theme/` writes a colour literal in code, and no
 *     component writes a number in an inline `style`.
 *
 * Features are converted one at a time, so rules 2 and 3 each list the files
 * that do not obey yet. A list only shrinks: a listed file that now obeys
 * fails the test until it is taken off, and an unlisted file that starts
 * breaking a rule fails it too.
 *
 * WHAT THIS DOES NOT CHECK — each is a reviewer's job:
 *  - data logic in a file not named `model.ts`, and a component that imports a
 *    rule from such a file (`scales.ts`, `arrangement.ts`, `rail.ts` …) — also
 *    one that only re-exports an adapter value: rule 2 does not follow re-exports;
 *  - derivation written inside a component, or inside a hook file beside it;
 *  - colours in the stylesheet (`theme/theme.test.tsx` holds the token rules),
 *    named colours (`'crimson'`) and colours assembled at run time;
 *  - sizes written as SVG attributes (`r={4}`), as module constants, or in a
 *    style object built outside the `style` attribute.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import ts from 'typescript';

const SRC = path.dirname(fileURLToPath(import.meta.url));

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sources(full);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name) ? [full] : [];
  });
}

interface Source {
  /** Path under `src`, with forward slashes on every platform. */
  readonly name: string;
  readonly tree: ts.SourceFile;
}

const parse = (name: string, text: string): Source => ({ name, tree: ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS) });
const FILES: readonly Source[] = sources(SRC).map((file) => parse(path.relative(SRC, file).split(path.sep).join('/'), readFileSync(file, 'utf8')));
const COMPONENTS = FILES.filter((f) => f.name.endsWith('.tsx'));

function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

interface Import {
  readonly from: string;
  /** False only when nothing but types crosses: `import type`, `export type … from`, or a clause whose every name is marked `type`. */
  readonly bringsValue: boolean;
}

/** Every way a file names another module: `import`, `export … from`, `import()` and `require()`. */
function importsOf(file: Source): Import[] {
  const found: Import[] = [];
  walk(file.tree, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const named = clause?.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : undefined;
      const typesOnly = clause !== undefined && (clause.isTypeOnly || (clause.name === undefined && named !== undefined && named.length > 0 && named.every((n) => n.isTypeOnly)));
      found.push({ from: node.moduleSpecifier.text, bringsValue: !typesOnly });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) {
      found.push({ from: node.moduleSpecifier.text, bringsValue: !node.isTypeOnly });
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
      const arg = node.arguments[0];
      if (arg !== undefined && ts.isStringLiteralLike(arg)) found.push({ from: arg.text, bringsValue: true });
    }
  });
  return found;
}

/** The source file a relative specifier names, or undefined for a package or a file that is not source. */
function resolve(from: Source, specifier: string, files: readonly Source[]): Source | undefined {
  if (!specifier.startsWith('.')) return undefined;
  const base = path.posix.join(path.posix.dirname(from.name), specifier.replace(/\.(js|ts|tsx)$/, ''));
  // the compiler's own order, so a `.ts` / `.tsx` pair resolves the same way on every platform
  for (const name of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
    const hit = files.find((f) => f.name === name);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/** One finding: the file and the piece of source that breaks the rule. */
type Finding = readonly [file: string, what: string];

/**
 * Compare what breaks a rule with the list of files allowed to, and say what
 * to do about each difference.
 */
function verdict(found: readonly Finding[], notYet: readonly string[]): { newViolations: string[]; noLongerViolating: string[] } {
  const breaking = new Map<string, string>();
  for (const [file, what] of found) if (!breaking.has(file)) breaking.set(file, what);
  return {
    // fix the file (use the feature's door, a token or a class) — do not add it to the list
    newViolations: [...breaking].filter(([file]) => !notYet.includes(file)).map(([file, what]) => `${file}: ${what}`).sort(),
    // the file was converted — take it off the list
    noLongerViolating: notYet.filter((file) => !breaking.has(file)).sort(),
  };
}
const CLEAN = { newViolations: [], noLongerViolating: [] };

// ── rule 1 ─────────────────────────────────────────────────────────────────────

/** Why a model reaches outside data logic, following every import it makes; undefined when it does not. */
function reachesOutsideDataLogic(model: Source, files: readonly Source[]): string | undefined {
  const seen = new Set<string>([model.name]);
  const queue: [Source, string][] = [[model, model.name]];
  for (let at = 0; at < queue.length; at += 1) {
    const [file, trail] = queue[at]!;
    // the model's own imports all count, types included: a model typed against React is shaped for it.
    // Further out only VALUE imports are followed — a type import loads nothing at run time.
    for (const { from, bringsValue } of importsOf(file)) {
      if (file !== model && !bringsValue) continue;
      if (/^react(-dom)?(\/|$)/.test(from)) return `${trail} → ${from}`;
      if (/\.css$/.test(from)) return `${trail} → ${from}`;
      const target = resolve(file, from, files);
      if (target === undefined) continue;
      if (target.name.endsWith('.tsx')) return `${trail} → ${target.name}`;
      if (!seen.has(target.name)) {
        seen.add(target.name);
        queue.push([target, `${trail} → ${target.name}`]);
      }
    }
  }
  return undefined;
}

describe('rule 1 — data logic stands alone', () => {
  it('a model reaches no React, no component and no stylesheet, through any file it imports', () => {
    const models = FILES.filter((f) => /(^|\/)model\.ts$/.test(f.name));
    expect(models.length).toBeGreaterThan(0);
    expect(models.map((m) => reachesOutsideDataLogic(m, FILES)).filter((why) => why !== undefined)).toEqual([]);
  });
});

// ── rule 2 ─────────────────────────────────────────────────────────────────────

/** Value imports a component must not make: the adapter, a library door, or the package's own root barrel (which re-exports the adapter). */
function dataRuleImports(file: Source, files: readonly Source[]): Finding[] {
  return importsOf(file)
    .filter((i) => i.bringsValue)
    .filter((i) => /^vizfootprint(\/|$)/.test(i.from) || /^(adapter\/|index\.ts$)/.test(resolve(file, i.from, files)?.name ?? ''))
    .map((i) => [file.name, `imports a value from '${i.from}'`]);
}

describe('rule 2 — a component imports no value from the adapter or a library door', () => {
  // not converted yet — each leaves this list when its feature gets a model and a door
  const NOT_YET = [
    'branches/DiscardModal.tsx',
    'branches/PathsModal.tsx',
    'editor/ChartEditor.tsx',
    'notes/NoteCell.tsx',
    'panels/SelectionChips.tsx',
    'sheet/AddAggregate.tsx',
    'sheet/ExportRows.tsx',
    'time/BranchMap.tsx',
  ];

  it('only the listed files still do, and every listed file still does', () => {
    expect(verdict(COMPONENTS.flatMap((f) => dataRuleImports(f, FILES)), NOT_YET)).toEqual(CLEAN);
  });

  it('the converted time-travel bar is not on the list', () => {
    expect(NOT_YET).not.toContain('time/TimeTravelBar.tsx');
  });
});

// ── rule 3 ─────────────────────────────────────────────────────────────────────

const COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(/;

/** The text of every string, template piece and JSX text in a file — code only, so a comment may quote a colour. */
function literalTexts(root: ts.Node): string[] {
  const texts: string[] = [];
  walk(root, (node) => {
    if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node)) texts.push(node.text);
  });
  return texts;
}

function colourLiterals(file: Source): Finding[] {
  return literalTexts(file.tree).filter((text) => COLOUR.test(text)).map((text) => [file.name, `writes the colour ${JSON.stringify(text.trim().slice(0, 40))}`]);
}

/**
 * Numbers written inside an inline `style`: a number literal, or a string or
 * template piece holding a digit. A variable is not a literal, whatever its
 * name, and neither is a token (`var(--vzf-space-3)`). ANY number counts —
 * `flex: 1` and `margin: 0` are choices the stylesheet should own too.
 */
function inlineStyleNumbers(file: Source): Finding[] {
  const found: Finding[] = [];
  walk(file.tree, (node) => {
    if (!ts.isJsxAttribute(node) || node.name.getText() !== 'style' || node.initializer === undefined) return;
    walk(node.initializer, (inner) => {
      const number = ts.isNumericLiteral(inner);
      // a property NAME is not a value: `['--vzf-space-2' as string]: w` sets a token, it writes no number
      const isName = ts.isPropertyAssignment(inner.parent) ? inner.parent.name === inner : ts.isComputedPropertyName(inner.parent) || (ts.isAsExpression(inner.parent) && ts.isComputedPropertyName(inner.parent.parent));
      if (isName) return;
      const texty = ts.isStringLiteralLike(inner) || ts.isTemplateHead(inner) || ts.isTemplateMiddle(inner) || ts.isTemplateTail(inner);
      if (number || (texty && /\d/.test(inner.text.replace(/var\(--[a-z0-9-]+\)/g, '')))) found.push([file.name, `writes ${inner.getText().slice(0, 40)} in an inline style`]);
    });
  });
  return found;
}

describe('rule 3 — a component chooses no colour, and no number in an inline style', () => {
  it('no source file outside the theme writes a colour literal', () => {
    // the theme's own presets and its colour maths are where colours are written
    expect(FILES.filter((f) => !f.name.startsWith('theme/')).flatMap(colourLiterals)).toEqual([]);
  });

  // not converted yet — each leaves this list when its numbers become tokens or classes
  const NOT_YET = ['charts/VizFrame.tsx', 'layout/VizCockpit.tsx', 'layout/VizPanel.tsx', 'panels/CommitLog.tsx', 'panels/GapsPanel.tsx', 'panels/ReadinessPanel.tsx', 'time/BranchMap.tsx'];

  it('only the listed files still write a number in an inline style, and every listed file still does', () => {
    expect(verdict(COMPONENTS.flatMap(inlineStyleNumbers), NOT_YET)).toEqual(CLEAN);
  });

  it('the time bar and its rail are not on the list: a place on the rail is a token the stylesheet reads', () => {
    expect(NOT_YET.filter((f) => f.startsWith('time/') && f !== 'time/BranchMap.tsx')).toEqual([]);
  });
});

// ── rule 4 ─────────────────────────────────────────────────────────────────────

/** Every file a source file names, resolved, value or type. */
const targetsOf = (file: Source, files: readonly Source[]): string[] => importsOf(file).map((i) => resolve(file, i.from, files)?.name ?? i.from);

/** The locate port's chart side reads the port's types, the scales, React and the package's one layout effect — nothing a pointer, a tour or an agent would bring. */
const LOCATE_MAY_READ = /^(charts\/locate\/|contract\/(?:locate|screenBar)\.ts$|primitives\/(?:scales|useIsomorphicLayoutEffect)\.ts$|react$)/;

/**
 * And from the definition door, exactly three names, each the library's one owner of a rule a sentence or a
 * place must obey: `quote` (outside text in a sentence), `momentOf` (the moment a date cell names) and `rowIdText`
 * (the text a cell names a row by, so a row asked by the number 7 is the row the hover names '7'). Named imports only.
 */
const LOCATE_MAY_TAKE_FROM_DEF: ReadonlySet<string> = new Set(['quote', 'momentOf', 'rowIdText']);
/** The pointer takes those three and one more: `DASHBOARD_LAYOUT`, the one address of the arrangement notes it places. */
const POINTER_MAY_TAKE_FROM_DEF: ReadonlySet<string> = new Set([...LOCATE_MAY_TAKE_FROM_DEF, 'DASHBOARD_LAYOUT']);
const DEF = 'vizfootprint/def';
const INTERACTION = 'vizfootprint/interaction';
const GRID_ADAPTER = 'charts/locate/boundsIndexGrid.ts';
const GRID_ONLY = new Set(['createBoundsCandidates']);
const PRESS = 'charts/locate/press.ts';
const SHAPES_ONLY = new Set(['rectHolds', 'circleHolds', 'ringsHold']);

/** What a file takes from the definition door that it may not (by default, what the locate port may not): any other name, or any form that is not a list of named imports. */
function defOverreach(file: Source, may: ReadonlySet<string> = LOCATE_MAY_TAKE_FROM_DEF, door = DEF): string[] {
  const found: string[] = [];
  walk(file.tree, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === door) {
      const clause = node.importClause;
      const named = clause?.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : undefined;
      if (clause === undefined || clause.name !== undefined || named === undefined) found.push(`${file.name} → ${door} (not a list of named imports)`);
      for (const n of named ?? []) if (!may.has((n.propertyName ?? n.name).text)) found.push(`${file.name} → ${door} · ${(n.propertyName ?? n.name).text}`);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === door) {
      found.push(`${file.name} → ${door} (re-exported)`);
    } else if (ts.isCallExpression(node) && node.arguments[0] !== undefined && ts.isStringLiteralLike(node.arguments[0]) && node.arguments[0].text === door) {
      found.push(`${file.name} → ${door} (loaded whole)`);
    }
  });
  return found;
}

/** The names a file takes from the definition door by named import, each by the name the door gives it. */
function namedFromDef(file: Source): string[] {
  const names: string[] = [];
  walk(file.tree, (node) => {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier) || node.moduleSpecifier.text !== DEF) return;
    const bindings = node.importClause?.namedBindings;
    if (bindings !== undefined && ts.isNamedImports(bindings)) for (const n of bindings.elements) names.push((n.propertyName ?? n.name).text);
  });
  return names;
}

describe('rule 4 — the charts answer "where", the page answers "seen"', () => {
  it('no chart imports the on-screen folder, by value or by type', () => {
    const charts = FILES.filter((f) => f.name.startsWith('charts/'));
    expect(charts.length).toBeGreaterThan(0);
    expect(charts.flatMap((f) => targetsOf(f, FILES).filter((t) => t.startsWith('onScreen/')).map((t) => `${f.name} → ${t}`))).toEqual([]);
  });

  it('the on-screen folder imports nothing from the library', () => {
    const page = FILES.filter((f) => f.name.startsWith('onScreen/'));
    expect(page.length).toBeGreaterThan(0);
    expect(page.flatMap((f) => targetsOf(f, FILES).filter((t) => !t.startsWith('onScreen/')))).toEqual([]);
  });

  it("the locate port's chart side and the port itself only use the existing port dependencies and the shared geometry grid and hit predicates in their adapters", () => {
    const locate = FILES.filter((f) => f.name.startsWith('charts/locate/') || /^contract\/(?:locate|screenBar)\.ts$/.test(f.name));
    expect(locate.length).toBeGreaterThan(1);
    const transform = 'primitives/viewBox.ts';
    expect(importsOf(FILES.find(f => f.name === transform)!)).toEqual([]);
    expect(locate.flatMap((f) => targetsOf(f, FILES).filter((t) =>
      !LOCATE_MAY_READ.test(t) && t !== DEF
      && !(f.name === 'charts/locate/viewport.ts' && t === transform)
      && !((f.name === GRID_ADAPTER || f.name === PRESS) && t === INTERACTION)
    ).map((t) => `${f.name} → ${t}`))).toEqual([]);
    expect(locate.flatMap((f) => defOverreach(f))).toEqual([]);
    expect(locate.flatMap((f) => defOverreach(f, f.name === PRESS ? SHAPES_ONLY : GRID_ONLY, INTERACTION))).toEqual([]);
    expect(locate.filter(f => targetsOf(f, FILES).includes(INTERACTION)).map(f => f.name).sort()).toEqual([GRID_ADAPTER, PRESS]);
    // every name is in use, so none stands on the list for nothing
    const taken = new Set(locate.flatMap((f) => namedFromDef(f)));
    expect([...LOCATE_MAY_TAKE_FROM_DEF].filter((name) => !taken.has(name))).toEqual([]);
  });

  it('refuses other search imports and namespace access in the grid adapter', () => {
    const file = parse(GRID_ADAPTER, [
      "import { createBoundsCandidates } from 'vizfootprint/interaction';",
      "import { createPointIndex } from 'vizfootprint/interaction';",
      "import * as all from 'vizfootprint/interaction';",
      "const more = await import('vizfootprint/interaction');",
    ].join('\n'));
    expect(defOverreach(file, GRID_ONLY, INTERACTION)).toHaveLength(3);
  });

  it('the definition-door check sees every name and form past the three allowed', () => {
    const file = parse(
      'charts/locate/x.ts',
      [
        "import { quote, momentOf as moment, rowIdText } from 'vizfootprint/def';",
        "import { buildDashboard } from 'vizfootprint/def';",
        "import * as def from 'vizfootprint/def';",
        "import def2 from 'vizfootprint/def';",
        "import 'vizfootprint/def';",
        "export { quote } from 'vizfootprint/def';",
        "const lazy = await import('vizfootprint/def');",
        "import { epochOf } from '../../primitives/scales.js';",
      ].join('\n'),
    );
    expect(defOverreach(file)).toEqual([
      'charts/locate/x.ts → vizfootprint/def · buildDashboard',
      'charts/locate/x.ts → vizfootprint/def (not a list of named imports)',
      'charts/locate/x.ts → vizfootprint/def (not a list of named imports)',
      'charts/locate/x.ts → vizfootprint/def (not a list of named imports)',
      'charts/locate/x.ts → vizfootprint/def (re-exported)',
      'charts/locate/x.ts → vizfootprint/def (loaded whole)',
    ]);
  });

  it('a chart reaching the on-screen folder is seen, by any import form', () => {
    const files = [parse('onScreen/index.ts', ''), parse('onScreen/seenAt.ts', ''), parse('charts/A.tsx', "import type { SeenAt } from '../onScreen/seenAt.js'; export { seenAt } from '../onScreen/index.js';")];
    expect(targetsOf(files[2]!, files)).toEqual(['onScreen/seenAt.ts', 'onScreen/index.ts']);
  });
});

/**
 * The pointer shows an act; it holds no session and draws no chart. It reads its own files, the locate port, the
 * on-screen check, the one rule that names a band's slots (`primitives/slotValues.ts` · `slotName`, so a pick on a
 * band is asked by the band's own spelling), the one rule that writes an amount (`primitives/amount.ts` ·
 * `amountText`, so the arrow's caption says an amount as the chart under it does), the one rule that says which window an axis draws
 * (`charts/window/windowSpan.ts` · `windowRefusal`, so no drag is offered for a window the chart refuses; the file
 * holds that rule alone and reads the session as types only, and the one reader of a date cell), the three named rules of the definition door the locate port may take
 * (`quote`, `momentOf`, `rowIdText`) and the arrangement's one address (`DASHBOARD_LAYOUT`), and two library doors as TYPES only: the session's act vocabulary and the agent's tool port
 * (`onScreen` wraps a port it is handed; it never makes one). From the agent's door it takes one value besides:
 * `readLandOptions`, the port's one reader of what a host states at `land`, so a statement `onScreen` lands for is
 * read by the same rule, in the same words, as the port reads it. A host that wires `onScreen` has already loaded
 * that door: it hands `onScreen` the port.
 */
const POINTER_MAY_READ = /^(pointer\/|contract\/(?:locate|screenBar)\.ts$|onScreen\/|primitives\/(?:slotValues|amount)\.ts$|charts\/window\/windowSpan\.ts$)/;
const SESSION = 'vizfootprint/session';
const AGENT = 'vizfootprint/agent';
const TYPES_ONLY: readonly string[] = [SESSION, AGENT];
/** The one value the pointer takes from the agent's door. */
const POINTER_MAY_TAKE_FROM_AGENT: ReadonlySet<string> = new Set(['readLandOptions']);

/** What a pointer file takes from the agent's door as a value that it may not: any value but the named one, or any form that is not a list of named imports. */
function agentOverreach(file: Source): string[] {
  const found: string[] = [];
  walk(file.tree, (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === AGENT) {
      const clause = node.importClause;
      if (clause === undefined || clause.isTypeOnly) return;
      const named = clause.namedBindings !== undefined && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : undefined;
      if (clause.name !== undefined || named === undefined) found.push(`${file.name} → ${AGENT} (not a list of named imports)`);
      for (const n of named ?? []) if (!n.isTypeOnly && !POINTER_MAY_TAKE_FROM_AGENT.has((n.propertyName ?? n.name).text)) found.push(`${file.name} → ${AGENT} · ${(n.propertyName ?? n.name).text}`);
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier) && node.moduleSpecifier.text === AGENT) {
      found.push(`${file.name} → ${AGENT} (re-exported)`);
    } else if (ts.isCallExpression(node) && node.arguments[0] !== undefined && ts.isStringLiteralLike(node.arguments[0]) && node.arguments[0].text === AGENT) {
      found.push(`${file.name} → ${AGENT} (loaded whole)`);
    }
  });
  return found;
}

/** What a pointer file reads that it may not, one line each. */
function pointerOverreach(file: Source, files: readonly Source[]): string[] {
  return importsOf(file)
    .filter((i) => {
      const target = resolve(file, i.from, files)?.name ?? i.from;
      // a value from the agent's door is judged by name, by `agentOverreach`
      return !(POINTER_MAY_READ.test(target) || target === DEF || (TYPES_ONLY.includes(target) && (!i.bringsValue || target === AGENT)));
    })
    .map((i) => `${file.name} → ${i.from}${i.bringsValue ? '' : ' (type)'}`);
}

describe('rule 5 — the pointer is its own entry, loaded only when a host asks for it', () => {
  it('only the lazy pointer and server entries can reach the pointer protocol', () => {
    const outside = FILES.filter(f => !f.name.startsWith('pointer/'));
    const edges = outside.flatMap(f => targetsOf(f, FILES)
      .filter(t => t.startsWith('pointer/') || t === 'screen/index.ts')
      .map(t => `${f.name} → ${t}`));
    // No re-export from the UI root. Keep the server entry independent of runtime
    // rendering as well, checked on the built import graph in packaging.test.mjs.
    const contract = [
      'screenInstructions', 'screenMenu', 'captions', 'recordWords', 'fieldWording',
      'screenLeaders', 'screenPointPlan',
      'screenPacket', 'screenFields', 'screenFocus', 'recordedAct',
    ];
    expect(edges.sort()).toEqual(contract.map(file => `screen/index.ts → pointer/${file}.ts`).sort());
  });

  it('the pointer reaches only its own files, the locate port, the on-screen check, the band\'s slot-name rule, the amount rule, the axis\'s window rule, three named rules and the arrangement\'s address from the definition door, and the session\'s and the agent port\'s types', () => {
    const pointer = FILES.filter((f) => f.name.startsWith('pointer/'));
    expect(pointer.length).toBeGreaterThan(1);
    expect(pointer.flatMap((f) => pointerOverreach(f, FILES))).toEqual([]);
    expect(pointer.flatMap((f) => defOverreach(f, POINTER_MAY_TAKE_FROM_DEF))).toEqual([]);
    expect(pointer.flatMap((f) => agentOverreach(f))).toEqual([]);
    // the one value is in use, so it does not stand on the list for nothing: what a host states at a land, and a person's yes read the same way
    expect(pointer.filter((f) => /import \{[^}]*\breadLandOptions\b[^}]*\} from 'vizfootprint\/agent'/.test(f.tree.text)).map((f) => f.name)).toEqual(['pointer/ask.ts', 'pointer/onScreen/port.ts']);
  });

  it('the axis\'s window rule comes alone: its file brings no value but the one reader of a date cell (no chart, no component, no session)', () => {
    const rule = FILES.find((f) => f.name === 'charts/window/windowSpan.ts')!;
    expect(importsOf(rule).filter((i) => i.bringsValue).map((i) => i.from)).toEqual([DEF]);
    expect(defOverreach(rule, new Set(['momentOf']))).toEqual([]);
    // and the pointer does read it, so the rule above is not an empty allowance
    expect(FILES.filter((f) => f.name.startsWith('pointer/') && targetsOf(f, FILES).includes(rule.name)).map((f) => f.name)).toEqual(['pointer/placementOf.ts']);
  });

  it('the checks see a pointer import by every form, and a value from the session', () => {
    const files = [parse('pointer/index.ts', ''), parse('pointer/play.ts', ''), parse('charts/A.tsx', "const p = await import('../pointer/index.js'); import type { Pointer } from '../pointer/play.js';")];
    expect(targetsOf(files[2]!, files)).toEqual(['pointer/index.ts', 'pointer/play.ts']);
    const reaching = parse('pointer/x.ts', "import { createSessionView } from '../adapter/index.js'; import { session } from 'vizfootprint/session'; import type { DispatchAction } from 'vizfootprint/session'; import { seenAt } from '../onScreen/index.js'; import type { VizToolsPort } from 'vizfootprint/agent'; import { vizAsTools } from 'vizfootprint/agent'; import type { Row } from 'vizfootprint/data';");
    expect(pointerOverreach(reaching, [...files, parse('adapter/index.ts', ''), parse('onScreen/index.ts', '')])).toEqual(['pointer/x.ts → ../adapter/index.js', 'pointer/x.ts → vizfootprint/session', 'pointer/x.ts → vizfootprint/data (type)']);
    expect(agentOverreach(reaching)).toEqual(['pointer/x.ts → vizfootprint/agent · vizAsTools']);
    const forms = parse('pointer/y.ts', "import { readLandOptions, type VizPrepared } from 'vizfootprint/agent'; import * as agent from 'vizfootprint/agent'; export { vizAsTools } from 'vizfootprint/agent'; export type { VizToolsPort } from 'vizfootprint/agent'; const a = await import('vizfootprint/agent');");
    expect(agentOverreach(forms)).toEqual(['pointer/y.ts → vizfootprint/agent (not a list of named imports)', 'pointer/y.ts → vizfootprint/agent (re-exported)', 'pointer/y.ts → vizfootprint/agent (loaded whole)']);
  });
});

// ── the checks themselves ──────────────────────────────────────────────────────

describe('the checks see what they claim to see', () => {
  it('imports: type-only against value, in every form a file can name a module', () => {
    const file = parse(
      'x/a.tsx',
      [
        "import type { A } from './a.js';",
        "import { type B, type C } from './b.js';",
        'import { type D, e } from "./c.js"',
        "import F from './d.js';",
        "import * as G from './e.js';",
        "  import './f.css';",
        "export { h } from './g.js';",
        "export type { I } from './h.js';",
        "const j = await import('./i.js'); const k = require('./j.js');",
        "import L, { type M } from './k.js';",
      ].join('\n'),
    );
    expect(importsOf(file).map((i) => `${i.from}:${i.bringsValue ? 'value' : 'type'}`)).toEqual([
      './a.js:type',
      './b.js:type',
      './c.js:value',
      './d.js:value',
      './e.js:value',
      './f.css:value',
      './g.js:value',
      './h.js:type',
      './i.js:value',
      './j.js:value',
      './k.js:value',
    ]);
  });

  it('rule 1: a component named by its .js specifier, React behind another file, and a stylesheet', () => {
    const files = [
      parse('f/model.ts', "import { rule } from './rule.js';"),
      parse('f/rule.ts', "import { useState } from 'react';"),
      parse('g/model.ts', "import { Bar } from './Bar.js';"),
      parse('g/Bar.tsx', 'export const Bar = 1;'),
      parse('h/model.ts', "import './look.css'; import type { T } from './types.js';"),
      parse('i/model.ts', "import { a } from './pure.js';"),
      parse('i/pure.ts', "import { b } from './model.js'; export const a = 1;"),
    ];
    const reach = (name: string): string | undefined => reachesOutsideDataLogic(files.find((f) => f.name === name)!, files);
    expect(reach('f/model.ts')).toBe('f/model.ts → f/rule.ts → react');
    expect(reach('g/model.ts')).toBe('g/model.ts → g/Bar.tsx');
    expect(reach('h/model.ts')).toBe('h/model.ts → ./look.css');
    // a cycle between pure files ends, and reaches nothing
    expect(reach('i/model.ts')).toBeUndefined();
    // a type import further out loads nothing at run time; the model's own type import of React still counts
    const typed = [parse('j/model.ts', "import { a } from './types.ts';"), parse('j/types.ts', "import type { ReactNode } from 'react'; export const a = 1;"), parse('k/model.ts', "import type { ReactNode } from 'react';")];
    expect(reachesOutsideDataLogic(typed[0]!, typed)).toBeUndefined();
    expect(reachesOutsideDataLogic(typed[2]!, typed)).toBe('k/model.ts → react');
  });

  it('rule 2: values from the adapter by any route; types never', () => {
    const files = [parse('index.ts', "export * from './adapter/index.js';"), parse('adapter/index.ts', ''), parse('adapter/types.ts', ''), parse('adapter/stepNav.ts', ''), parse('time/rail.ts', '')];
    const breaks = (text: string): string[] => dataRuleImports(parse('time/Bar.tsx', text), files).map(([, what]) => what);
    expect(breaks("import * as nav from '../adapter/stepNav.js';")).toHaveLength(1);
    expect(breaks("import { emptyState } from '../adapter/types.js';")).toHaveLength(1);
    expect(breaks("import { createSessionView } from '../adapter/index.js';")).toHaveLength(1);
    expect(breaks("import { createSessionView } from '../index.js';")).toHaveLength(1);
    expect(breaks("import { cellString } from 'vizfootprint/data';")).toEqual(["imports a value from 'vizfootprint/data'"]);
    expect(breaks("export { pathToRoot } from '../adapter/stepNav.js';")).toHaveLength(1);
    expect(breaks("import type { CommitView } from '../adapter/types.js'; import { type A } from 'vizfootprint/def';")).toEqual([]);
    // stated limit: a rule file outside the adapter is not seen
    expect(breaks("import { railScope } from './rail.js';")).toEqual([]);
  });

  it('rule 3: a colour in code is seen, a colour in a comment is not', () => {
    const seen = (text: string): number => colourLiterals(parse('x/A.tsx', text)).length;
    expect(seen("const a = '#fff';")).toBe(1);
    expect(seen('const a = <rect fill="#1b2430" />;')).toBe(1);
    expect(seen("const a = `1px solid ${'rgba(0, 0, 0, 0.2)'}`;")).toBe(1);
    expect(seen("const a = 'oklch(60% 0.1 200)';")).toBe(1);
    expect(seen("const u = 'http://x'; const a = '#abc';")).toBe(1);
    expect(seen("// the old default was #7c5cff\n/* rgb(1, 2, 3) */ const a = 'var(--vzf-brand)';")).toBe(0);
    expect(seen("const id = `#${commit}`; const label = '# of rows';")).toBe(0);
  });

  it('rule 3: a number anywhere inside an inline style is seen; a variable and a token are not', () => {
    const seen = (style: string): number => inlineStyleNumbers(parse('x/A.tsx', `const a = <div style={${style}} />;`)).length;
    expect(seen('{ margin: 0 }')).toBe(1);
    expect(seen("{ fontSize: '0.8em' }")).toBe(1);
    expect(seen('{ width: `${w ?? 380}px` }')).toBe(1);
    expect(seen('{ transform: `translateX(${x}px)`, width: 12 }')).toBe(1);
    expect(seen('{ width: px({ n: 12 }) }')).toBe(1);
    expect(seen('on ? { width: 12 } : undefined')).toBe(1);
    expect(seen('{ height: h2, width, top: scrollTop }')).toBe(0);
    expect(seen("{ gap: 'var(--vzf-space-2)', ['--vzf-tick' as string]: `${tick}px` }")).toBe(0);
    expect(seen("{ ['--vzf-space-2' as string]: w, ['--vzf-seq-1']: v, '--vzf-surface-2': u }")).toBe(0);
    expect(seen("{ ['--vzf-space-2' as string]: '4px' }")).toBe(1);
    expect(seen('given')).toBe(0);
  });

  it('a difference from a list says which way it goes', () => {
    expect(verdict([['a.tsx', 'x'], ['a.tsx', 'y'], ['b.tsx', 'z']], ['b.tsx', 'c.tsx'])).toEqual({ newViolations: ['a.tsx: x'], noLongerViolating: ['c.tsx'] });
  });
});
