# Encoding preferences

[rules.ts](rules.ts) holds predicates for column facets and channel use. [policy.ts](policy.ts) orders the default rules. [placement.ts](placement.ts) applies the first matching rule and explains the resulting rank.

The override test in `placement.test.ts` uses a local rule list. The ranking suite in `../recommend.test.ts` checks default and custom policies.

## Ranking without changing eligibility

`whatFits` determines membership. A recommender can reorder the accepted columns and explain that order. It cannot reinstate a rejection.

Check coverage first. A column below `SPARSE_SHARE` or with no values trails columns that cover the rows. When counts are unavailable, make no inference. Each reason reports the counts or their absence.

Within a coverage group, the first applicable rule wins. A negative rank prefers a column, zero preserves ordinary table order and a positive rank demotes it. Each rule names its channel, a predicate over the column facet and a sentence explaining the result. Pass a different rule list to `policyRecommender` or supply a custom `Recommender`.

The default reads type, scale, role, field name and counts. For a scatter with both origins available, it offers predictions on x and measurements on y, following the observed-versus-predicted convention discussed by Piñeiro and colleagues (2008). An unpaired origin changes nothing. The `better` direction informs the explanation only. A column family in `group` says nothing about which row values repeat. The default leaves group, label and unit out of its ranking.
