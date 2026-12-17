/**
 * THE REAL REGISTRIES: every list in the code that says what a person or an agent can do, read
 * at test time and turned into names (`store.emit`, `dispatch.verb.select`, ...). Nothing here
 * is typed in by hand, so a member added to the code is a name the table does not have, and
 * `loopTable.test.tsx` fails until the table says where it belongs.
 *
 * Runtime lists are imported. A list that exists only as a TypeScript type (an interface's
 * members, a union of strings, the handler props of a component) is read from its source file
 * with the TypeScript compiler's parser.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { openRecentActs, vizToolDescriptors } from 'vizfootprint/agent';
import { ORDERED_ACT_KINDS, type OrderedHistory } from 'vizfootprint/session';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const UI = join(ROOT, 'ui', 'src');

const parse = (file: string): ts.SourceFile => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

function declaration<T extends ts.Node>(file: string, name: string, is: (node: ts.Node) => node is T & { name: ts.Identifier }): T {
  let found: T | undefined;
  ts.forEachChild(parse(file), (node) => {
    if (is(node) && node.name.text === name) found = node;
  });
  if (found === undefined) throw new Error(`${relative(ROOT, file)} declares no ${name}: the registry moved, point this file at its new home`);
  return found;
}

/** Read inherited doors as well as the direct members on the public interface. */
function membersOf(program: ts.Program, file: string, name: string): string[] {
  const source = program.getSourceFile(file);
  const found = source?.statements.find((node): node is ts.InterfaceDeclaration =>
    ts.isInterfaceDeclaration(node) && node.name.text === name);
  if (!found) throw new Error(`${relative(ROOT, file)} declares no ${name}`);
  const checker = program.getTypeChecker();
  for (const clause of found.heritageClauses ?? []) {
    for (const parent of clause.types) {
      if (checker.getTypeAtLocation(parent).flags & ts.TypeFlags.Any) throw new Error(`Missing parent of ${name}`);
    }
  }
  return checker.getTypeAtLocation(found).getProperties().map((member) => member.name);
}

/** The strings of a union type such as `'point' | 'interval'`. */
function unionOf(file: string, name: string): string[] {
  const found = declaration(file, name, ts.isTypeAliasDeclaration);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isLiteralTypeNode(node) && ts.isStringLiteral(node.literal)) out.push(node.literal.text);
    ts.forEachChild(node, visit);
  };
  visit(found.type);
  return out;
}

/** The source files under a folder, `.ts` and `.tsx`: not a test, a browser check, a fixture or a declaration file. */
function sourcesUnder(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourcesUnder(path, out);
    else if (/\.tsx?$/.test(name) && !name.endsWith('.d.ts') && !/\.(test|browser)\.|fixture/.test(name)) out.push(path);
  }
  return out;
}

const isHandler = (name: string): boolean => /^on[A-Z]/.test(name);

/**
 * The name a prop is filed under: the interface or type alias that declares it, wherever that
 * is (`VizBarProps.onEmit` is declared in `charts/barProps.ts`, a `.ts` file beside the
 * component). A prop declared in a type written inline (on a component's parameter, in
 * `forwardRef<…, { … }>`, in `Component<{ … }>`) is filed under the component
 * (`ProposalRow.onAccept`).
 */
function ownerOf(prop: ts.Symbol, component: string): string {
  for (let node: ts.Node | undefined = prop.declarations?.[0]?.parent; node !== undefined; node = node.parent) {
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return node.name.text;
    if (ts.isParameter(node) || ts.isSourceFile(node)) break;
  }
  return component;
}

/** Every property of a type, every arm of a union included (a union's own properties are only the shared ones). */
function propertiesOf(type: ts.Type): ts.Symbol[] {
  return type.isUnion() ? type.types.flatMap(propertiesOf) : type.getProperties();
}

/** True when a node draws: it holds JSX or a `createElement` call. */
function draws(node: ts.Node): boolean {
  if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)) return true;
  if (ts.isCallExpression(node) && /(^|\.)createElement$/.test(node.expression.getText())) return true;
  return ts.forEachChild(node, draws) ?? false;
}

/** `memo(…)`, `forwardRef(…)`, `React.memo(…)`: a call that makes a component of what it is handed. */
const wraps = (node: ts.Expression): boolean => ts.isCallExpression(node) && /(^|\.)(memo|forwardRef)$/.test(node.expression.getText());

/** The name a file's unnamed default export is filed under: the file's own name (`AnonArrow.tsx` gives `AnonArrow`). */
const fileName = (node: ts.Node): string => basename(node.getSourceFile().fileName).replace(/\.tsx?$/, '');

/** True for a declaration written `export default …`. */
const isDefault = (node: ts.Node): boolean => ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword);

/**
 * A component, or a value that may be one. The answer is the name it is filed under, the node
 * whose type the checker is asked for its call (or construct) signatures, and `made` when its
 * value comes from a call the text cannot judge (a factory), so that the checker decides.
 *
 *   - a function, a class, or a variable whose value is a function or a call, named with a
 *     capital, that draws (or wraps a component with `memo` or `forwardRef`);
 *   - an unnamed default export (`export default function (…) {…}`, `export default (…) => …`,
 *     `export default memo(…)`) that draws or wraps: filed under the file's name;
 *   - a variable named with a capital whose value is any other call (`makeChip('soft')`): `made`.
 */
function componentOf(node: ts.Node): { readonly name: string; readonly at: ts.Node; readonly made?: true } | undefined {
  let name: string | undefined;
  let body: ts.Node | undefined;
  if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name === undefined && isDefault(node)) [name, body] = [fileName(node), node];
  else if (ts.isExportAssignment(node) && node.isExportEquals !== true) [name, body] = [fileName(node), node.expression];
  else if ((ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isClassDeclaration(node)) && node.name !== undefined) [name, body] = [node.name.text, node];
  else if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer !== undefined && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer) || ts.isCallExpression(node.initializer))) [name, body] = [node.name.text, node.initializer];
  if (name === undefined || body === undefined || !/^[A-Z]/.test(name)) return undefined;
  const at = (ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) && node.name !== undefined ? node.name : body;
  if (draws(body) || (ts.isExpression(body) && wraps(body))) return { name, at };
  if (ts.isVariableDeclaration(node) && ts.isCallExpression(body)) return { name, at, made: true };
  return undefined;
}

/**
 * Whether a value made by a call is a component: its type can be called (or constructed) and
 * gives back what React draws. `unknown` when the checker types the call `any` or `unknown`.
 */
function madeComponent(checker: ts.TypeChecker, at: ts.Node): boolean | 'unknown' {
  const type = checker.getTypeAtLocation(at);
  if ((type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0) return 'unknown';
  const signatures = [...type.getCallSignatures(), ...type.getConstructSignatures()];
  return signatures.some((signature) => /\b(?:Element|ReactNode|ReactElement|Component)\b/.test(checker.typeToString(signature.getReturnType())));
}

/** The props type of each signature a component's value can be called (or, for a class, constructed) with. */
function propsTypesOf(checker: ts.TypeChecker, at: ts.Node): ts.Type[] | string {
  const symbol = checker.getSymbolAtLocation(at);
  const type = symbol !== undefined ? checker.getTypeOfSymbolAtLocation(symbol, at) : checker.getTypeAtLocation(at);
  const signatures = [...type.getCallSignatures(), ...type.getConstructSignatures()];
  if (signatures.length === 0) return `its type (${checker.typeToString(type)}) has no call or construct signature`;
  const props = signatures.flatMap((signature) => (signature.parameters[0] === undefined ? [] : [checker.getTypeOfSymbolAtLocation(signature.parameters[0], at)]));
  if (props.some((prop) => (prop.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0)) return 'its props are typed `any` or `unknown`, so their handlers cannot be listed';
  return props;
}

export interface HandlerProps {
  /** Every handler prop read, as `<declaring type>.<prop>`. */
  readonly props: readonly string[];
  /** Every component whose props could not be read, as `<file> · <component>: <why>`. */
  readonly unreadable: readonly string[];
}

/**
 * Every handler prop (`on` + a capital) a component under `dir` can be given, as
 * `<declaring type>.<prop>`: the list of everything a component can tell its host a person did.
 *
 * Read with the TypeScript checker, not by the text of one file, so a prop is seen however its
 * type is written (declared in another file, inherited through `extends`, joined by `&`, picked
 * by `Omit`/`Pick`, in one arm of a union, inline on the parameter) and however the component
 * is written: a function or an arrow, `FC<P>` / `FunctionComponent<P>`, `memo(…)` of an arrow
 * or a named function, `forwardRef(…)`, a class, an unnamed default export (filed under its
 * file's name), a value a factory function returns (the checker decides: it can be called and
 * gives back what React draws), in a `.tsx` file or a `.ts` file that calls `createElement`. Two sources, both kept: the props of every component, and every interface
 * declared in a `.tsx` or `props.ts` file (the options and handlers its hooks take, such as `BrushHandlers`).
 * A component whose props the checker cannot give, and a value from a call the checker types
 * `any` (so that nobody can tell whether it is a component), is listed in `unreadable`, never
 * skipped.
 */
export function handlerProps(dir: string, tsconfig: string): HandlerProps {
  const files = sourcesUnder(dir);
  return readProps(files, registryProgram(files, tsconfig));
}

function registryProgram(files: readonly string[], tsconfig: string): ts.Program {
  const config = ts.getParsedCommandLineOfConfigFile(tsconfig, {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (problem) => { throw new Error(ts.flattenDiagnosticMessageText(problem.messageText, '\n')); } });
  return ts.createProgram(files, config?.options ?? {});
}

function readProps(files: readonly string[], program: ts.Program): HandlerProps {
  const checker = program.getTypeChecker();
  const out = new Set<string>();
  const unreadable: string[] = [];
  const add = (type: ts.Type, component: string): void => {
    for (const prop of propertiesOf(type)) if (isHandler(prop.name)) out.add(`${ownerOf(prop, component)}.${prop.name}`);
  };
  for (const file of files) {
    const source = program.getSourceFile(file);
    if (source === undefined) throw new Error(`the TypeScript program did not load ${relative(ROOT, file)}`);
    const visit = (node: ts.Node): void => {
      if (ts.isInterfaceDeclaration(node) && (file.endsWith('.tsx') || basename(file) === 'props.ts')) add(checker.getTypeAtLocation(node), node.name.text);
      const component = componentOf(node);
      const kind = component?.made === true ? madeComponent(checker, component.at) : true;
      if (component !== undefined && kind === 'unknown') unreadable.push(`${relative(ROOT, file)} · ${component.name}: it is made by a call whose result is typed \`any\` or \`unknown\`, so the reader cannot tell whether it is a component`);
      else if (component !== undefined && kind) {
        const props = propsTypesOf(checker, component.at);
        if (typeof props === 'string') unreadable.push(`${relative(ROOT, file)} · ${component.name}: ${props}`);
        else for (const type of props) add(type, component.name);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return { props: [...out], unreadable: unique(unreadable) };
}

const unique = (list: readonly string[]): string[] => [...new Set(list)];

/** Every `enum` in a tool's input schema, as `<tool>.<property>.<value>`. */
function enumsOf(tool: string, schema: unknown, path: readonly string[] = []): string[] {
  if (schema === null || typeof schema !== 'object') return [];
  if (Array.isArray(schema)) return schema.flatMap((inner) => enumsOf(tool, inner, path));
  const node = schema as Record<string, unknown>;
  const out: string[] = [];
  if (Array.isArray(node['enum'])) out.push(...(node['enum'] as unknown[]).map((value) => `${tool}.${path.join('.')}.${String(value)}`));
  for (const [key, inner] of Object.entries(node)) {
    if (key === 'enum') continue;
    if (key === 'properties' && inner !== null && typeof inner === 'object') {
      for (const [property, below] of Object.entries(inner)) out.push(...enumsOf(tool, below, [...path, property]));
    } else out.push(...enumsOf(tool, inner, path));
  }
  return [...new Set(out)];
}

export interface Registry {
  /** What the registry is, in words, for the README. */
  readonly what: string;
  /** Where it lives. */
  readonly where: string;
  readonly members: readonly string[];
  /** What the reader met and could not read, each with the file, the name and why: empty, or the registry is not whole. */
  readonly unreadable: readonly string[];
}

/** Every registry, each member under a name no other registry uses. */
export function readRegistries(journal: OrderedHistory): Readonly<Record<string, Registry>> {
  const tools = [...vizToolDescriptors({ selectionHistory: true }), openRecentActs(journal).descriptor()];
  const files = sourcesUnder(UI);
  const session = join(ROOT, 'src', 'session', 'contract.ts');
  const program = registryProgram([...files, session], join(ROOT, 'ui', 'tsconfig.json'));
  const props = readProps(files, program);
  return {
    store: {
      what: "the screen store's doors: what a panel or a chart can ask of the session for a person",
      where: 'ui/src/adapter/session/contract.ts · interface SessionView',
      members: membersOf(program, join(UI, 'adapter', 'session', 'contract.ts'), 'SessionView').map((member) => `store.${member}`),
      unreadable: [],
    },
    session: {
      what: "the session's own doors",
      where: 'src/session/contract.ts · interface InteractionSession',
      members: membersOf(program, session, 'InteractionSession').map((member) => `session.${member}`),
      unreadable: [],
    },
    callback: {
      what: 'what a renderer can say to its host',
      where: 'ui/src/contract/protocol/handshake.ts · interface RendererCallbacks',
      members: membersOf(program, join(UI, 'contract', 'protocol', 'handshake.ts'), 'RendererCallbacks').map((member) => `callback.${member}`),
      unreadable: [],
    },
    emission: {
      what: 'the kinds of selection a renderer can emit',
      where: 'ui/src/contract/protocol/capabilities.ts · type EmissionKind',
      members: unionOf(join(UI, 'contract', 'protocol', 'capabilities.ts'), 'EmissionKind').map((kind) => `emission.${kind}`),
      unreadable: [],
    },
    prop: {
      what: 'the handler props of every component',
      where: 'ui/src/**/*.{ts,tsx} · every `on…` prop of every component, and of every interface declared in a .tsx or props.ts file, read by the TypeScript checker',
      members: props.props.map((prop) => `prop.${prop}`),
      unreadable: props.unreadable,
    },
    tool: {
      what: "the agent's tools",
      where: 'vizfootprint/agent · vizToolDescriptors({ selectionHistory: true }) and openRecentActs(...).descriptor()',
      members: tools.map((tool) => `tool.${tool.name}`),
      unreadable: [],
    },
    enum: {
      what: "every closed list in a tool's input schema (the verbs, the path actions, the link kinds and responses, ...)",
      where: "the same descriptors · every `enum` of every tool's inputSchema",
      members: tools.flatMap((tool) => enumsOf(tool.name, tool.inputSchema)),
      unreadable: [],
    },
    act: {
      what: 'the kinds of act the ordered journal names',
      where: 'vizfootprint/session · ORDERED_ACT_KINDS',
      members: ORDERED_ACT_KINDS.map((kind) => `act.${kind}`),
      unreadable: [],
    },
  };
}
