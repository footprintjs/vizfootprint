/**
 * `name/` — the library's one content name, its one canonical text and its one
 * hash. A leaf: it imports nothing from any other folder, no Node builtin and
 * no platform crypto (`./architecture.test.ts` reads the imports). See
 * `./README.md`.
 */
export { contentName, contentNameFold, contentNameOfBytes, contentNameOfText } from './contentName.js';
export type { ContentNameFold } from './contentName.js';
export { canonicalDefinitionText, canonicalText, definitionUnreadable, MAX_DEPTH, MAX_TEXT_LENGTH } from './canonical.js';
export { asUint8Array, type ObserveNamedBytes } from './binary.js';
export { CONTENT_KINDS } from './kinds.js';
export type { ContentKind } from './kinds.js';
export { sha256, sha256Fold } from './sha256.js';
export type { Sha256Fold } from './sha256.js';
