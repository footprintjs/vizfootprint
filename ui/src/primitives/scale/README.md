# Scale calculations

[linear.ts](linear.ts) and [log.ts](log.ts) convert between values and positions. [extent.ts](extent.ts) chooses the builder. [domain.ts](domain.ts) holds the chart domain and [bands.ts](bands.ts) resolves categorical slots.

Keep numeric rounding in [round.ts](round.ts) and label fit in [ticks.ts](ticks.ts). [notes.ts](notes.ts) describes omissions in data units. A brush uses the scale's own inverse and exact domain endpoints, covered by the reversed-axis test in `linear.test.ts`.
