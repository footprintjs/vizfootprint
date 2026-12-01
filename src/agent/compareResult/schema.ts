import {
  EMISSION_KINDS, ENCODING_RESPONSES, LINK_KINDS, LINK_ON_CLEAR, LINK_RESPONSES,
} from '../../links/types.js';

type Kind = 'array' | 'boolean' | 'integer' | 'null' | 'number' | 'object' | 'string';

/** The draft-07 subset shared by the advertised schema and the pure checker. */
export interface Shape {
  readonly type?: Kind | readonly Kind[];
  readonly const?: boolean | string;
  readonly enum?: readonly string[];
  readonly minimum?: number;
  readonly properties?: Readonly<Record<string, Shape>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: false | Shape;
  readonly items?: Shape | readonly Shape[];
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly additionalItems?: false;
  readonly oneOf?: readonly Shape[];
  readonly $ref?: '#/definitions/json';
  readonly 'x-vizfootprint-text'?: 'runtime-text' | 'authored-by-person';
}

const string = { type: 'string' } as const;
const runtimeText = { ...string, 'x-vizfootprint-text': 'runtime-text' } as const;
const authoredText = { ...string, 'x-vizfootprint-text': 'authored-by-person' } as const;
const count = { type: 'integer', minimum: 0 } as const;
const literal = (value: string | boolean): Shape => ({ const: value });
const vocabulary = (words: readonly string[]): Shape => ({ type: 'string', enum: [...words] });
const array = (items: Shape) => ({ type: 'array', items } as const);
const closed = (required: Record<string, Shape>, optional: Record<string, Shape> = {}) => ({
  type: 'object', properties: { ...required, ...optional }, required: Object.keys(required), additionalProperties: false,
} as const);
const variants = (oneOf: readonly Shape[]) => ({ type: 'object', oneOf } as const);

const json = { $ref: '#/definitions/json' } as const;
export const markedJson = { ...json, 'x-vizfootprint-text': 'runtime-text' } as const;
const jsonDefinition: Shape = {
  oneOf: [
    { type: ['string', 'number', 'boolean', 'null'] },
    array(json),
    { type: 'object', additionalProperties: json },
  ],
};

const fieldPair = {
  type: 'array', items: [runtimeText, runtimeText], minItems: 2, maxItems: 2, additionalItems: false,
} as const;
const remapping = array(closed({ from: runtimeText, to: runtimeText }));
const link = closed({
  source: runtimeText,
  kind: vocabulary(LINK_KINDS),
  target: runtimeText,
  response: vocabulary([...new Set([...LINK_RESPONSES, ...ENCODING_RESPONSES])]),
}, {
  mapping: remapping, channels: remapping, onClear: vocabulary(LINK_ON_CLEAR), fold: authoredText, label: authoredText,
});
const fold = variants([
  closed({
    kind: literal('selection'),
    viewId: runtimeText,
    clause: closed({ kind: vocabulary(EMISSION_KINDS), field: runtimeText, value: markedJson }, { fields: fieldPair }),
    commitId: string,
  }),
  closed({ kind: literal('encoding'), viewId: runtimeText, channel: runtimeText, field: runtimeText, commitId: string }),
  closed({
    kind: literal('prose'), viewId: runtimeText, slot: runtimeText,
    record: { type: 'object', additionalProperties: markedJson }, commitId: string,
  }),
  closed({ kind: literal('analysis'), analysisId: runtimeText, field: string, value: markedJson, commitId: string }),
  closed({ kind: literal('link'), edgeId: runtimeText, link, commitId: string }),
]);
const side = closed({ ref: runtimeText, tip: string, rows: { ...count, type: ['integer', 'null'] } });
const oneSided = array(closed({ key: runtimeText, value: fold }));
const gap = (op: 'compare' | 'toolCall') => closed({
  code: literal('guard-failed'), op: literal(op), detail: runtimeText, ts: count,
}, { target: runtimeText });

function freezeTree<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const entry of Object.values(value)) freezeTree(entry);
    Object.freeze(value);
  }
  return value;
}

export const compareOutputSchema = freezeTree({
  $schema: 'http://json-schema.org/draft-07/schema#',
  ...variants([
    closed({
      ok: literal(true), a: side, b: side, ancestor: { type: ['string', 'null'] },
      changed: array(closed({ key: runtimeText, a: fold, b: fold })), onlyA: oneSided, onlyB: oneSided,
    }),
    closed({ ok: literal(false), gap: gap('compare') }),
    closed({ ok: literal(false), reason: literal('PAYLOAD_INVALID'), detail: runtimeText }, { gap: gap('toolCall') }),
  ]),
  definitions: { json: jsonDefinition },
});
