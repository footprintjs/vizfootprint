// Implementation and design notes in predicate/README.md.
export { isSQLNull, literalToSQL, exactLiteralSQL, notOnePlainValue, quoteIdent } from './predicate/literals.js';
export { resolvePredicateSQL, executablePredicateSQL, isClearedSQL } from './predicate/executable.js';
export { mosaicDescriptorSQL } from './predicate/descriptor.js';
export { type Membership, membershipOf, matchesClause, clauseMatcher } from './predicate/matcher.js';
