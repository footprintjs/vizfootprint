// Implementation and design notes in evaluation/README.md.
export { PRESENT, asCell, holderOf } from './evaluation/guards.js';
export type { GroupAnswer, Holds } from './evaluation/guards.js';
export { compile, evaluate } from './evaluation/compile.js';
export type { Compiled } from './evaluation/compile.js';
export { readerOver, readerFor, evaluateRow } from './evaluation/reader.js';
