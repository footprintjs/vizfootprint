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
import { dirname, join, relative } from 'node:path';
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

/** The members of an interface, by name. */
function membersOf(file: string, name: string): string[] {
  const found = declaration(file, name, ts.isInterfaceDeclaration);
  return found.members.map((member) => (member.name === undefined ? '' : member.name.getText())).filter((member) => member !== '');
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

function sourcesUnder(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sourcesUnder(path, out);
    else if (name.endsWith('.tsx') && !/\.(test|browser)\.|fixture/.test(name)) out.push(path);
  }
  return out;
}

/**
 * Every handler prop (`on` + a capital) of every interface declared in a component file of
 * `ui/src`, as `<Interface>.<prop>`. This is the list of everything a component can tell its
 * host a person did.
 */
function handlerProps(): string[] {
  const out: string[] = [];
  for (const file of sourcesUnder(UI)) {
    ts.forEachChild(parse(file), (node) => {
      if (!ts.isInterfaceDeclaration(node)) return;
      for (const member of node.members) {
        const name = member.name?.getText() ?? '';
        if (/^on[A-Z]/.test(name)) out.push(`${node.name.text}.${name}`);
      }
    });
  }
  return out;
}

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
}

/** Every registry, each member under a name no other registry uses. */
export function readRegistries(journal: OrderedHistory): Readonly<Record<string, Registry>> {
  const tools = [...vizToolDescriptors({ selectionHistory: true }), openRecentActs(journal).descriptor()];
  return {
    store: {
      what: "the screen store's doors: what a panel or a chart can ask of the session for a person",
      where: 'ui/src/adapter/sessionView.ts · interface SessionView',
      members: membersOf(join(UI, 'adapter', 'sessionView.ts'), 'SessionView').map((member) => `store.${member}`),
    },
    session: {
      what: "the session's own doors",
      where: 'src/session/session.ts · interface InteractionSession',
      members: membersOf(join(ROOT, 'src', 'session', 'session.ts'), 'InteractionSession').map((member) => `session.${member}`),
    },
    callback: {
      what: 'what a renderer can say to its host',
      where: 'ui/src/contract/types.ts · interface RendererCallbacks',
      members: membersOf(join(UI, 'contract', 'types.ts'), 'RendererCallbacks').map((member) => `callback.${member}`),
    },
    emission: {
      what: 'the kinds of selection a renderer can emit',
      where: 'ui/src/contract/types.ts · type EmissionKind',
      members: unionOf(join(UI, 'contract', 'types.ts'), 'EmissionKind').map((kind) => `emission.${kind}`),
    },
    prop: {
      what: 'the handler props of every component',
      where: 'ui/src/**/*.tsx · every `on…` member of every interface',
      members: handlerProps().map((prop) => `prop.${prop}`),
    },
    tool: {
      what: "the agent's tools",
      where: 'vizfootprint/agent · vizToolDescriptors({ selectionHistory: true }) and openRecentActs(...).descriptor()',
      members: tools.map((tool) => `tool.${tool.name}`),
    },
    enum: {
      what: "every closed list in a tool's input schema (the verbs, the path actions, the link kinds and responses, ...)",
      where: "the same descriptors · every `enum` of every tool's inputSchema",
      members: tools.flatMap((tool) => enumsOf(tool.name, tool.inputSchema)),
    },
    act: {
      what: 'the kinds of act the ordered journal names',
      where: 'vizfootprint/session · ORDERED_ACT_KINDS',
      members: ORDERED_ACT_KINDS.map((kind) => `act.${kind}`),
    },
  };
}
