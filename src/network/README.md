# Network

[ties.ts](ties.ts) reads the rows of an edge table as the ties of a network. The session's walks ([`../session/neighbourhood.ts`](../session/neighbourhood.ts)) use it. [network.ts](network.ts) reads a node table and an edge table together, for the layouts `layered` and `grid`. The layout `stress` and the network chart still read edge rows on their own: `stress` matches keys as text, and the positions it has recorded rest on that ([`../analysis/layout/graph.ts`](../analysis/layout/graph.ts)). `ties.ts` and `network.ts` import the data readers file by file and nothing else, and [picture/](picture/README.md) imports the types of `network.ts` and the hit tests of `../interaction`. So opening `vizfootprint/interaction` loads no data engine. `vizfootprint/interaction` exports `networkOf`, `networkPicture`, `treeOf`, `mapAt` and `mapOfPick` with their types. They are **Experimental**. A table can also say what its nodes are inside of: [boxes inside boxes](#boxes-inside-boxes-one-map-at-a-time).

```ts
import { oneNodePerDate, sameKey, tiesOf } from './ties.js';

tiesOf([{ from: 'flour', to: 'bread' }, { from: 'salt' }], ['from', 'to']); // [['flour', 'bread']]
sameKey(1, '1');                                                           // false

const day = () => new Date('2026-03-01');
const { rows, nodeOf } = oneNodePerDate([{ from: day(), to: 'a' }, { from: day(), to: 'b' }], ['from', 'to']);
rows[0].from === rows[1].from;                                             // true
nodeOf('2026-03-01') === rows[0].from;                                     // true
```

[picture/](picture/README.md) draws up a network, with a place for each node, as plain data: lines, arrowheads, what is under a point and where a key goes.

Three rules.

1. **Two keys are the same node when they have the same type and the same value.** `1` and `"1"` are two nodes. This is the rule a `Map` key follows, so `NaN` is itself and `0` is `-0`.
2. **An end with no value names no node.** A row that misses either end is not a tie. Only `null` and `undefined` are missing. `0`, `''` and `false` are ordinary keys.
3. **A date is one node by its moment.** Every row holds its own `Date` object, so `oneNodePerDate` hands on one object per moment. This is the rule a selection finds `Date` cells by ([A `Date` cell is a moment](../data/README.md#a-date-cell-is-a-moment)).
   - A node may be asked for with a `Date` or with ISO text. The end with the very same text answers first, then the `Date` end of that moment, and then the first text end that names the moment, because DuckDB hands its dates back as text.
   - Text ends stay text. `2026-03-01` and `2026-03-01T00:00:00.000Z` in one column are two nodes.
   - An invalid `Date` names no node. A `Date` that is not a plain one, such as an instance of a subclass, is handed on, and the session refuses the walk that reaches it.

A tie keeps the order its columns were named in. Name the source column first and the ties point from source to target. Which column is the source is the dashboard's to declare ([Relations, law 8](../def/README.md#relations--the-edges-between-tables)).

## A whole network, read once

`networkOf` joins the two tables into plain data, or answers one sentence that says why not. An edge holds the positions of its two nodes, so nothing after it compares keys again.

```ts
import { networkOf } from './network.js';

const items = [{ id: 'flour' }, { id: 'bread' }];
const steps = [{ from: 'flour', to: 'bread' }, { from: 'salt', to: 'bread' }];
networkOf(items, steps, { key: 'id', source: 'from', target: 'to' }, { directed: true });
// { directed: true,
//   nodes: [{ key: 'flour', row: 0 }, { key: 'bread', row: 1 }],
//   edges: [{ row: 0, source: 0, target: 1 }],
//   omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 1 } }
```

| what the rows hold | what comes back |
|---|---|
| a node with no key, an edge with an empty end, an edge to a node that is not there | left out, and counted under `omitted` |
| an edge that names node `1` as `"1"`, or a date as its text | left out and counted, and `typesDiffer` holds the sentence. The caller decides: a layout refuses |
| two node rows with one key | refused |
| a key column with both `1` and `"1"`, or a date and a text of the same moment | refused: two spellings of one key |
| a key that is an object and not a plain `Date` | refused, in the node table and at an end |
| a column that no row has | refused, with the columns there are |

Name the edge table's own key as `edgeKey` when it has one, and each edge carries its cell as `key`. The key rules above hold for that column too. An edge with an empty key cell stays, without `key`.

`row` is the row's place in the table that was handed in, counted from 0. The edge from a node to itself is an edge, and so is one that is there twice.

## Boxes inside boxes, one map at a time

A node table can declare [`levels`](../def/README.md#levels-what-a-row-is-inside-of): the columns that say what a row is inside of, outermost first. One map shows what stands directly inside one box, or on the first map.

**A step inside is a pick.** To open the Bakery is to pick `dept = bakery` on the node layer. The map is read from that pick and from the rows, and is kept nowhere else. So a step in time, an undo and a replay lead to the right map with no rule of their own. Save the pick and never the path: a path that went through JSON holds a date as text.

```ts
import { mapAt } from './map.js';
import { networkOf } from './network.js';
import { mapOfPick } from './pick.js';
import { treeOf } from './tree.js';

const things = [{ id: 'door', area: 'front', dept: null }, { id: 'oven', area: 'back', dept: 'bakery' }, { id: 'shelf', area: 'back', dept: 'store' }];
const asks = [{ from: 'door', to: 'oven' }, { from: 'door', to: 'shelf' }, { from: 'oven', to: 'shelf' }];
const network = networkOf(things, asks, { key: 'id', source: 'from', target: 'to' }, { directed: true });
const tree = treeOf(network, things, { key: 'id', levels: ['area', 'dept'] });
const { path } = mapOfPick(tree, { kind: 'point', field: 'dept', value: 'bakery' }); // ['back', 'bakery']
mapAt(tree, path);
// inside: oven. Beside: front, store.
// lines: front > oven, which stands for row 0, and oven > store, which stands for row 2
// fates: { beside: 2, elsewhere: 1, … }
```

| file | one job |
|---|---|
| [tree.ts](tree.ts) | the boxes, from the level columns, and where each node stands |
| [map.ts](map.ts) | one map as an ordinary network, with one fate for each edge row |
| [pick.ts](pick.ts) | which map a pick shows |
| [gestures.ts](gestures.ts) | what to pick for a press, to let go and to go up |

`networkOf` and `treeOf` answer `{ rejected }` in place of a network or a tree, so look first. Read the rows with nobody's clause (`viewQuery` with `viewId: null`), or a filter in another chart changes the shape of the map.

**The boxes.**

1. A box is made from the values. Three rows with `area = back` make the box `back`, and no row has to describe it.
2. With `boxRows`, a row whose own key is its last level value describes that box and is not a node beside it. It is a switch and not a guess: a thing may have the name of the box it is in.
3. Two values are one box by the rule of a key: same type, same value, and a date by its moment. An object is refused.
4. A level cell is blank when it is `''`, or when the library's filters read it as empty: missing, `null`, a number that is not finite, or an invalid date. Blanks at the end are fine. A blank with a value after it is a hole: nobody can say where that row is, so it is left out and counted (`nodesWithHole`). For the key itself `''` stays an ordinary key, as above.
5. A box opens when a pick of its value reaches no other box on its level (`opens`). One value that makes two boxes on one level (`support` in two areas) opens neither. Both are drawn, and a press says what to change.
6. A text finds a `Date` cell of the moment it names ([A `Date` cell is a moment](../data/README.md#a-date-cell-is-a-moment)). So where a level holds a `Date` and a text of its moment, the text does not open. The date still opens beside `2026-05-01`, and not beside `2026-05-01T00:00:00.000Z`, because that is how a saved pick holds the date.

**A map.** Nodes come first by the order of the rows, then what stands beside, by the order of the edge rows. `row` is -1 for a box that no row describes. A box and a node, or two boxes beside, may hold one `key`, so tell them apart by their position in `nodes`. [`networkPicture`](picture/README.md) takes a map as it is. In a drawing of your own, [a press on a box opens it](../../ui/src/binding/network/README.md#going-inside-a-box).

- A line whose two ends are both drawn is that row's own line. It keeps the edge's `key`, and a lifted line has none.
- A line from deeper inside is lifted to the boxes that hold its ends. All lifted rows between the same two places are one line, and `rows` says which. With a direction, each way has its own. It is never merged with a row's own line. `rows` is there also when it stands for one row, and `row` is the first of them.
- What stands beside is the first box on the way to the other end that does not hold the open one.

Each edge row has exactly one fate, and the fates add up to the edge rows.

| fate | meaning |
|---|---|
| `line` | both ends are inside this map |
| `beside` | one end is inside, the other in a place beside |
| `within` | both ends are inside one box of this map |
| `own` | it is a line of the open box itself |
| `around` | one end is inside, the other is the open box or a box around it |
| `elsewhere` | both ends are outside |
| `unknown` | an end is empty, names no node, or names a node with a hole |

`map.within(node)` says which nodes a mark stands for, as positions in `whole.nodes`: itself, or for a box its own row and everything inside it, at any depth. So a drawing can dim a box when nothing in it is left. `map.boxRow(path)` is the row that describes the box at `path`, or -1, so a drawing can name any box on the way in by its own row.

**Which map a pick shows.** What a pick keeps is asked from `clauseMatcher`, the reader every filter in memory uses. So lists, ranges, `exclude` and walks need no rule here.

| the pick | the map |
|---|---|
| nothing, or a pick that was cleared | the first one |
| one value of a level column | the inside of that box |
| a list or a range on a level column | the deepest map on which those boxes stand |
| anything else, also all but some values | the deepest map on which all the rows it keeps can be seen, themselves or inside a box |
| it keeps no row of the table | the first one, with the reason `gone` |
| it keeps rows, and each of them has no key or has a hole | the first one, with the reason `no-place` |
| no row has a column that it reads | the first one, with the reason `no-place` |

A pick may read a column that is no level, such as a status. Hand in the rows with that column too (`clauseFields` names it). Without it the pick has no place.

**What a gesture picks.**

| gesture | the pick |
|---|---|
| press a box, here or beside | its value on its level column |
| press a node, or a box with nothing inside | its key. `NaN` and `Infinity` are refused, because a filter reads them as empty |
| let go, or press a step of the path | the box of that map on its level column, or nothing on the first map |
| go up | the same for the map around this one |

A node can stand in a box that no pick opens. Then letting go leads to the nearest box around it that opens.

**A map answers for itself.** `map.pickOf(node)` and `map.pickOfMap(path)` are the picks of the table above. `map.chosen(clause)` says of each node and box whether a pick names it, and how many places it names inside a closed box. When some boxes of a list are there and others are not, `boxesGone` counts the ones that are not. `map.whole` is the network the map was made from. So code that turns gestures into acts or says what is chosen needs only the type `NetworkMap`, and a drawing without boxes loads none of this.

Nothing here grows with rows times boxes, and nothing calls itself. [What a map costs](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/bench/boxes/README.md).

Run `npx vitest run src/network`.
