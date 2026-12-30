# An annual result becomes a story

The host owns the question, scope, source editions, readers and permissions. Pass only information that may be shared, including original counts, underlying row IDs and public source URLs. A reference identifies the exact selected result. It does not grant access. A caller cannot submit facts or text for the article.

1. `admit.ts` copies bounded annual inputs with one point per year. Rows are nonnegative observations or explicit gaps. Use one to eight distinct series, up to 30 years and up to 64 source IDs per observation. Give a measured zero its own ID. Use `value: null, ids: []` for a gap.
2. `measure.ts` calculates percentage change and optional rates. A rate uses the same year's denominator and the host's scale. Missing or zero divisors leave the rate unknown. An optional earlier row adds context to a totals chart only.
3. `write.ts` creates text spans and adjacent marks together. Connect each phrase's keys to the chart in that section. Match marks across charts by overlap in their evidence IDs. A common ID shows shared inputs, never causation. Render text literally and allow only approved external links.
4. `create.ts` arranges the sections. With incomplete endpoints, a zero starting value or a tie at two decimal places there is no unique leader. For totals, the optional context chart compares the series closest in growth to the reference group with its adjusted values. Lines must break at missing years.
5. `tool.ts` provides the native tool. Give it a per-user result reader. Optionally provide a question resolver for the same user. Both must check current access before returning their data.

Re-read the current, authorized input and run `validateStory` before displaying a saved result. This checks consistency with that input. It cannot detect a falsified source or replace access checks. Numbers use ordinary floating-point arithmetic and English formatting. No forecasting, causal interpretation, model call or publication occurs here.

See [the public example](../README.md) and [the tests](story.test.ts).
