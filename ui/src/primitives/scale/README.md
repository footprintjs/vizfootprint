# Scale calculations

[linear.ts](linear.ts) and [log.ts](log.ts) convert between values and positions. [extent.ts](extent.ts) chooses the builder. [domain.ts](domain.ts) holds the chart domain and [bands.ts](bands.ts) resolves categorical slots.

Keep numeric rounding in [round.ts](round.ts) and label fit in [ticks.ts](ticks.ts). [notes.ts](notes.ts) describes omissions in data units. A brush uses the scale's own inverse and exact domain endpoints, covered by the reversed-axis test in `linear.test.ts`.

[text.ts](text.ts) fits words to a room without measuring them. `clipToWidth` cuts one line and `linesToWidth` writes a few, broken between words. The second counts room in the columns of a fixed-width font: a Latin, Greek, Cyrillic, Hebrew, Arabic, Thai, Lao or Georgian letter takes one, and any other script and every emoji take two, because a browser draws them from another font. `clipToWidth` counts every character as one, unless it is handed `columnsOfCharacter`. A pattern handed to `linesToWidth` names what is drawn whole or not at all, such as a number.

```ts
linesToWidth('bread with walnuts and seeds', 96, 6, 2); // { lines: ['bread with', 'walnuts and see…'], clipped: true }
```
