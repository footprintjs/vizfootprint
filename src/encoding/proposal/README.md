# Chart proposals

[contract.ts](contract.ts) defines the request, limits and result. [candidates.ts](candidates.ts) combines legal bindings and produces reasons. [charts.ts](charts.ts) asks the encoding rules about each whole candidate before offering it.

`charts.test.ts` checks omissions. The proposal suite in `../propose.test.ts` checks the offered bindings against the same rules a dashboard uses.
