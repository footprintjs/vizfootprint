// Implementation and design notes in proposal/README.md.
export { PROPOSAL_LIMIT, PROPOSAL_CANDIDATES, PROPOSAL_BINDINGS, OFFER_SENTENCES } from './proposal/contract.js';
export type { ProposalKind, ChartProposal, ChartProposals, ProposeChartsInput } from './proposal/contract.js';
export { proposeCharts, proposableKinds } from './proposal/charts.js';
