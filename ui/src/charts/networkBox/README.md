# A node drawn as a box

A box shows a name, what the thing is, how it is doing and a small badge. [boxNode](boxNode.tsx) hands it to the network chart: `networkRenderer({ node: boxNode() })`. [A whole example](../VizNetwork/README.md#boxes-on-a-map-the-chart-lays-out). [NetworkBox](NetworkBox.tsx) draws one from plain texts, a size and whether it is selected. It is SVG only, it measures nothing and it holds no state.

```tsx
const size = boxSize({ subtitle: 'what', status: 'state', tone: 'health' }); // the columns that are bound, or nothing
const texts = boxTexts({ name: 'Oven', subtitle: 'stone', status: 'stopped', tone: 'bad', badge: 0 });
<svg viewBox="-100 -60 200 120"><NetworkBox texts={texts} size={size} chosen="selected" /></svg> // around 0, 0
boxName(texts); // 'Oven · stone · stopped (bad) · 0'
```

| File | Its one job |
| --- | --- |
| [size.ts](size.ts) | how big a box is, and where its rows are |
| [texts.ts](texts.ts) | from the cells of a row to texts, and to one accessible name |
| [drawing.ts](drawing.ts) | where each text stands, cut to its room, as plain data |
| [NetworkBox.tsx](NetworkBox.tsx) | the drawing, with the signs of the tones |
| [boxNode.tsx](boxNode.tsx) | the node slot of the chart: from the bound columns and a row to the size, the drawing and the words |

## The rules

1. **`boxSize` is the only place that says how big a box is.** The layout, the lines and the drawing ask it. It reads which channels are bound and the text scale, never the texts, so all boxes of a chart have one size. A width or a scale that is not above 0 gives the default. The badge stands beside the name and needs no row. The host may set the width. The least width is 80 px at text scale 1.
2. **Letters are counted, not measured.** The words use the theme's fixed-width font, where a letter is 0.6 of its height, and [`linesToWidth`](../../primitives/scale/README.md) counts the columns. The sizes of the letters are attributes from `boxSize`, so the room and the letters cannot disagree. A theme that names a wider font, or a rare sign wider than two letters, can still reach past the room.
3. **A cut shows "…", and the whole text is in `boxName`.** In small letters a number is one unbreakable word, because `1,2…` reads as a smaller one: it is drawn whole, or the text ends before it. A number is digits of any script with a sign, an exponent, direction marks, and `,` `.` `，` `．` `’` `'` `٬` `٫`, a raised sign (`10⁻⁵`), a no-break space, or a plain space before three digits between them. A date, a time, a range, `3/4` and `1.2×10⁵` are several numbers. The minus in a range stays with the number before it, so no line starts with a minus that is none. A unit or a word such as `million` is not part of a number: a cut may fall between them. Direction isolates may stand around a number, not inside it.
4. **A cell that is missing or blank says nothing, and so does one of invisible characters. A 0 is a value.** The chart says the name ([nodeName](../VizNetwork/nodeName.ts)): the label, or the key without one. A number there names something, so it keeps its digits as a category on an axis does. Any other number is an amount: `1,234`.
5. **`tone` is one of `good`, `warning` and `bad`, spelled like that.** Anything else is neutral and has no sign. The three signs differ in outline and in the mark inside, so colour is never the only difference. A tone with no status beside it says its own word.
6. **A selection is worn on the border**, as on a circle: 2 px in the ink when selected, dashed when left out. The border is drawn inside the box, so a line that ends at the box ends at its border. The chart fades a box, and draws the ring of the keyboard 3 px outside it. A box can be selected and wear the ring, and the two stay apart.
7. **A box that holds others has a line down each side**, as a flowchart marks a step that has steps of its own. Only [a map of boxes](../VizNetwork/README.md#going-inside-a-box) draws one. Its badge says how much is directly in it. A box with a row of its own shows the bound `badge` column instead. A box with nothing inside has no such lines.

## Where the look comes from

One size for every node and a fixed set of rows is what the graph view of Apache Airflow does (name, kind of task, state). Name, second line and one main figure are the parts of a node in Grafana's node graph. The size is known before the layout runs, as dagre asks for a `width` and a `height` per node. A box is placed by its middle, as in dagre and in [`networkPicture`](../../../../src/network/picture/README.md).

## The colours

No new theme colour. The words are `ink` and `inkSoft` on `surface`, 4.5 to 1 or better. The signs are `ok`, `clay` and `danger`, 3 to 1 or better. [colours.test.ts](colours.test.ts) reads the stylesheet and computes each pair in the four shipped themes. `agent` is no warning: it is the colour of the assistant's own acts, and it reaches 2.1 to 1 on white. The resting border is `inkFaint`, 2.97 to 1 in `slateLight`. It tells nothing the name does not, and the two high-contrast themes make it 7 to 1 or better. Where the system forces its colours, every part asks for one of them.

Run `npx vitest run ui/src/charts/networkBox`.
