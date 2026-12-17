# Chart proposals

[contract.ts](contract.ts) defines the request, limits and result. [candidates.ts](candidates.ts) combines legal bindings and produces reasons. [charts.ts](charts.ts) asks the encoding rules about each whole candidate before offering it.

`charts.test.ts` checks omissions. The proposal suite in `../propose.test.ts` checks the offered bindings against the same rules a dashboard uses.

## How proposals are assembled

`whatFits` decides whether a column is legal on a channel. The recommender orders the legal candidates and explains preferences. A proposal combines these answers across channels. Each offered binding carries both the requirement and the reason for its placement.

Keep these enumeration constraints even when the host changes the recommender.

- Use each column at most once in a chart. Leave kinds without bindable channels, such as a plain table, to the picker.
- Exclude a declared note and a column with a known `nonMissing` count of zero. An unknown count does not establish emptiness.
- Apply `rowNameGroupsNothing` to grouping channels. Near-unique labels rarely produce useful groups. A placement axis can still use a row name for a labelled list.
- Skip a binding where every column has one distinct value among at least two present cells. A constant beside a varying column can still be useful.

Check `ChartProposals.notEnumerated` for exclusions and capacity limits. The candidate limit per channel and the binding limit per kind bound the search before the result limit is applied. Keep their values in [contract.ts](contract.ts).
