# Validation order

[dashboard.ts](dashboard.ts) collects all problems in declaration order. It hands the same default table to [links](links.ts) and [encodings](encodings.ts). [Data checks](data.ts) share one set of absence fields across tables. [Actors](actors.ts) validate view identities and capabilities before any links use them. [Policy](policy.ts) checks the remaining settings last.

Parsing leaves host locators writable. Building may seal locators only after every phase succeeds. `dashboard.test.ts` checks that a partial definition reports errors from multiple phases.
