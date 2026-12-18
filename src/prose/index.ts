/**
 * vizfootprint/prose — the chart text layer: a view's words as declared data with
 * an author, a level of claim, and a basis; one validator behind three doors;
 * staleness derived at read. See ./README.md.
 */
export { DASHBOARD_PROSE_ID, NOTE_PROSE_PREFIX, isNoteSubject, PROSE_SLOTS, CLAIM_LEVELS, AUTHOR_KINDS, PROPOSAL_LANE } from './types.js';
export { mentionAt } from './mentionReader.js';
export { mentionsToRefs, resolveMention } from './mentions.js';
export type { MentionWorld, Mentions, UnresolvedMention, MentionTarget } from './mentions.js';
export { readLinks, parseLinks, resolveLinks, unparseLinks, targetMention, bracketSafe } from './link.js';
export type { TypedPiece, TypedText, TypedLink, ParsedLinks, Unparsed } from './link.js';
export { NO_NUMBER_REASONS, wordsNumber, claimAfterEdit } from './linkClaim.js';
export type { NoNumberReason, WordsNumber, LinkNow, LinkBefore } from './linkClaim.js';
export type { ProseSlot, ClaimLevel, AuthorKind, ProseAuthor, ProseBasis, ProseRef, ServedRef, ProseRecord, ProseProposal, ProposalStatus, ProseDecl, ProseStatus, ProseProblem, ProseSurface } from './types.js';
export { CLAIM_MEASURES, CHECK_STATUSES, DATA_VERSION_REASONS, NOT_CHECKED_REASONS, carriesClaim, claimFaults, isProseClaim, spanDigitsAgree, digitRuns, storedClaimReadable, GROUPING_SEPARATORS } from './claim.js';
export type { ClaimMeasure, ProseClaim, ClaimFault, CheckStatus, NotCheckedReason, ClaimCheck, ReadableClaimRef } from './claim.js';
export { PROSE_SENTENCES, fillProse } from './sentences.js';
export { validateProseRecord, validateProseDecls, proseRefuses } from './validate.js';
export type { ProseWorld } from './validate.js';
export { proseStatus, constructionLine } from './status.js';
export type { ProseWorldNow } from './status.js';
