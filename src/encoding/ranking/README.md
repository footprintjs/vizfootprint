# Encoding preferences

[rules.ts](rules.ts) holds predicates for column facets and channel use. [policy.ts](policy.ts) orders the default rules. [placement.ts](placement.ts) applies the first matching rule and explains the resulting rank.

The override test in `placement.test.ts` uses a local rule list. The ranking suite in `../recommend.test.ts` checks default and custom policies.
