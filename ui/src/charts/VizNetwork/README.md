# Network charts

One component with two drawings. [chart](chart.tsx) picks one of them.

| file | its part |
|---|---|
| [classic](classic.tsx) | straight lines and dots, as in 11.2.0 |
| [pictured](pictured.tsx) | the new drawing: arrows, edges to press, your own marks |
| [joined](joined.ts) | the two lists as one picture, kept until a place, an end, a key or a size changes |
| [marks](marks.tsx) | one node and one edge of the new drawing, and what happens when yours throws |
| [auto layout](autoLayout.ts) | the chart finds the places itself. All of it comes in with `autoLayout`, so a page without it does not load it |
| [map frame](MapFrame.tsx), [map box](mapBox.ts) | the frame a map scrolls in, and how large the map is |
| [network maps](networkMaps.ts), [map network](MapNetwork.tsx), [on map](onMap.ts) | going inside a box: what `maps` holds, the chart of one map, and what a line or a box stands for. All of it comes in with `networkMaps` |
| [emitted](emitted.ts) | one recorded step as the emission the chart sends, and the answer to it |
| [ceilings](ceilings.ts) | how many nodes and lines one drawing shows |
| [node name](nodeName.ts) | what a node is called, in its box and in every sentence |
| [reading](reading.ts), [layout](layout.tsx), [walk gesture](walkGesture.ts), [walked nodes](walkedNodes.ts) | what both share: places, selections, dimming, the walk |
| [types](types.ts) | the props |

## Two drawings

A network that uses a new part is drawn from its picture and is one tab stop. Every other network is the classic chart. The new parts are `directed`, `edgePress`, `node`, `edge`, `edgeKinds`, `edgeLabelsOnFocus`, `layout` and `maps`. All of them are **experimental**.

| | classic | new |
|---|---|---|
| lines | straight, from middle to middle | end at the node, and lines between the same two nodes part |
| tab stops | one for each node | one for the chart. The arrow keys move along the edges |
| an edge to a node that is not on the frame | drawn to its place | not drawn, and counted in a note on the chart |
| nodes | | in the same places, or where a `layout` puts them |
| a `domain` smaller than the data | cuts off what is outside it | the same |

The chart holds both drawings, so a page with a network chart loads about 20 KB more, compressed, than with 11.2.0, whichever one it shows. The frame of the new drawing grows a little when a loop, a bow or a large node reaches past the chart's box.

## Two tables on one frame

Compute one pair of linear scales over both node positions and edge endpoints. The host can record positions with `layout` and copy them to the edge rows with `bringOver`. Keeping the layout in the record lets playback redraw the same links. The renderer wrapper owns any limit on what it can display.

Use `selection` for nodes and `edgeSelection` for edges. When a host omits the edge selection, use the endpoint rule. Dim rows excluded by other views while keeping the marks available.

## Keys that are not text

`NetworkNode.id` is the text a node is drawn and tied by. When the key in the data is a number, `true`/`false` or a `Date`, give it as `cell` beside the id: `{ id: '7', cell: 7, x, y }`. A press and a walk send `cell`, so the recorded act finds the node's rows. Without `cell` they send `id`. `networkRenderer` fills it in from the rows. If the edges table spells the same key another way (`"7"` there, `7` on the nodes), the renderer asks the walk in the edges' spelling (`NetworkWalk.keyOf`). When no edge row on screen names the node, it uses the kind of key the other edge rows have. A date needs no such care on the network itself: the session finds it in any spelling, and `walkedNodes` finds its node again in the answer, also in one read back from a saved record. A linked view of the nodes table compares the recorded ids with its own column. So hold a date the same way in both tables: as a `Date`, or as the same text.

## Walks and hover

Alt or Option on a node asks the session for a walk on the edge layer. The host chooses a one-hop or two-hop neighbourhood, a component, a path, or everything `upstream` or `downstream` of the node. The last two need a dashboard whose relations declare a direction ([law 8](../../../../src/def/README.md#relations--the-edges-between-tables)). A path takes two gestures. The first records the seed neighbourhood. The second reads that seed from the live selection and asks for the path. Looking up the seed again after a seek keeps playback consistent.

An assistant's walk can be shown the same way: the arrow goes to the node and presses it. Say in the pointer's lookup where the nodes are ([a walk is shown on its node](../../pointer/README.md#a-walk-is-shown-on-its-node)).

Hover highlights the node, its incident edges and the opposite endpoints without recording an action. Maintain independent pointer and focus targets so moving the mouse away cannot clear an active keyboard highlight.

## Arrows

Declare `end` on the two relations of the edge table, and pass `ends` from the view's layer on to the renderer ([the frame](../../contract/README.md)). `networkRenderer` then draws the arrows and offers two more walks, "what leads here" and "what this reaches". The arrows follow the declared ends, also when the layer binds its `source` and `target` the other way round. A layer that binds other columns gets no arrows, because nobody declared their direction. Without a session, say it yourself:

```tsx
<VizNetwork nodes={nodes} edges={edges} keyField="item" directed
  ends={{ source: 'uses', target: 'makes', labels: { source: 'ingredient', target: 'result' } }} />
```

`ends` names the two columns for the words. The chart then says how many edges come in and go out of a node.

## Edges you can press

```tsx
<VizNetwork {...props} edgePress={{ field: 'step', emit: edgesVoice }} />
```

`field` is the key column of the edge table, read from `NetworkEdge.row`. It may be one of the two end columns, as in the table of a tree with one row for each child. `emit` is the voice of the edges layer. An edge is then pressed, reached with the keyboard and selected as a node is. The press area is 24 pixels wide where nothing is nearer. An edge with an empty key cannot be selected, and the chart says so. Two edges with one key are refused in words. With the renderer it is `networkRenderer({ edgeKeyField: 'step' })`. A layer that binds a `key` channel does not change the chart by itself.

A press on empty space, and Delete, let go of what is selected here: one step for the nodes and one for the edges, both sent at once. A host with a state of its own lets go of both. A session lands the first, and the next press or Delete takes the edges.

## Your own marks

```tsx
<VizNetwork {...props}
  node={{ shape: { width: 90, height: 34 }, draw: ({ node, state }) => <Card item={node.row} chosen={state.selected} /> }}
  edge={({ path, state }) => <path d={path} fill="none" stroke={state.selected ? 'black' : 'gray'} />} />
```

Both functions return SVG. A node is drawn around (0, 0), an edge in the chart's pixels. `shape` may also be a function of the node and the size of the text. Lines end at the shape, and a press counts anywhere in it. A shape gives sizes and nothing else, so a measured rectangle is a shape too. When a shape is a box, lines lead around the boxes in their way. Boxes cost more to draw than circles for that reason, which is felt in a network of thousands of edges. The chart keeps the press, the focus ring, the fading and the words. A mark is drawn again only when something it is given changes, so keep the two functions outside your component or in `useCallback`. When one of them throws, or answers what React cannot draw, that mark gets the plain drawing, the chart says how many, and the first error goes to `reportError`. The next mark or another function is another try. On a server that holds for your function only: React has no boundaries there, so a component inside your drawing that throws ends the whole render.

## Kinds of edges

```tsx
const kinds = edgeKinds({ field: 'how', looks: { van: { label: 'By van' }, bike: { label: 'By bike', line: 'dashed', light: true } } });

<VizNetwork {...props} edgeKinds={kinds} />
```

Each kind has its own line, and a legend under the drawing. With the renderer, bind the `kind` channel on the edges layer: `networkRenderer({ kinds: { van: { label: 'By van' } } })`. `edge` is told the kind and its look as `kind`. A chart without kinds does not load the kinds or the legend. [Which line a kind gets](../edgeKinds/README.md)

They go together with boxes and with a map the chart lays out. The legend then stands under the frame, stays there when the map scrolls, and takes its rows from the height you gave. An exported picture holds the whole map and the legend under it.

## Captions on the edges

`edgeLabelsOnFocus` captions the edge that is pointed at, focused or selected. `showEdgeLabels` captions all, and wins. In the new drawing a caption that can be shown is also said with its edge. With the renderer, bind the `label` channel on the edges layer. On the nodes layer the same channel is the name of a node. It is one name with two owners, and each layer binds its own column. On the edges layer it captions the edge in hand, and `networkRenderer({ edgeLabels: 'all' })` captions every edge.

A node may also say more in words than its name: `words` in the node slot answers one text, for its title and for a person who cannot see it. An edge is always said with the names of its ends.

## Boxes, on a map the chart lays out

Two plain tables are enough. No layout act, and no column with a position:

```tsx
import { layered } from 'vizfootprint/analysis';
import { autoLayout, boxNode, networkRenderer } from 'vizfootprint/ui';

const items = [
  { item: 1, name: 'flour', what: 'rye and wheat', state: 'in stock', health: 'good', left: 12 },
  { item: 2, name: 'dough', what: 'rests for a night', state: 'resting' },
  { item: 3, name: 'bread', what: 'baked at six', state: 'sold out', health: 'bad', left: 0 },
];
const steps = [{ step: 1, uses: 1, makes: 2 }, { step: 2, uses: 2, makes: 3 }];

// the layers of the view, in the dashboard
const layers = [
  { layerId: 'steps', table: 'steps', chartKind: 'network', channels: ['key', 'source', 'target'], initial: { key: 'step', source: 'uses', target: 'makes' } },
  { layerId: 'items', table: 'items', chartKind: 'network', channels: ['key', 'label', 'subtitle', 'status', 'tone', 'badge'],
    initial: { key: 'item', label: 'name', subtitle: 'what', status: 'state', tone: 'health', badge: 'left' } },
];

// the chart
networkRenderer({ node: boxNode(), layout: autoLayout(layered), edgeKeyField: 'step' });
```

**`boxNode()`** goes into `node`. A box shows what the nodes layer binds, and each of the five channels is optional:

| channel | in the box |
|---|---|
| `label` | the name. Without one it is the key. On the edges layer `label` is the caption of an edge |
| `subtitle` | what the thing is, on at most two lines |
| `status` | how it is doing, in words |
| `tone` | the colour and the sign of the status: `good`, `warning` or `bad`. Any other value is neutral |
| `badge` | a short text or a count. Blank shows none, and 0 is a value |

A text that does not fit ends in "…". The title and the spoken name have all of it. The assistant reads the five columns by name and label, never a cell. `boxNode({ width: 220 })` makes all boxes wider. [How a box is drawn](../networkBox/README.md).

Where your table has other words than the three tones, derive a column and bind that one. The page brings `derive` along: `buildDashboard(def, { analyses: [derive] })`, with `derive` from `vizfootprint/calculations`.

```ts
analyses: { health: { builtin: 'derive', table: 'items', name: 'health', column: { ops: 1, kind: 'row',
  expr: { op: 'case', args: [{ op: 'lt', args: [{ col: 'left' }, { lit: 1 }] }, { lit: 'bad' }, { lit: 'good' }] } } } }
```

**`autoLayout(layered)`** goes into `layout`, for boxes, circles or a drawing of your own. It takes `layered`, `grid` or `stress` from `vizfootprint/analysis`, or a layout you write: an object with a `name` and a function `place`. So a page carries only the layout it imports.

- It runs once for one network, and again when a node, a size, an edge or the layout changes. A hover, the focus, a selection and the size of the chart do not run it.
- Nothing about it is recorded. The same rows give the same map, so a step back or a replay draws it again.
- `x` and `y` are not read. The edges layer is the one that binds `source` or `target`, or whose relations declare its ends.
- The map is drawn one to one. A small one stands in the middle. A large one scrolls, opens where the keyboard begins, and follows the keyboard. Of a box that is wider than the frame it shows the left side. In a closed tab it opens when the tab does. A person who scrolled away stays there when new rows come, unless these move the mark the keyboard is on: then the map goes to that mark.
- When nothing names the edges layer, the chart says so and draws neither table.
- When a layout gives no map, the chart says which one and why. One node alone is always drawn.
- `layered` reads from top to bottom. `grid` fills rows and columns in row order. `stress` puts near what is linked. Where hundreds of nodes hang on one, take `grid`, or `layered` for one long row: with `stress` their boxes can lie over each other, and the chart then says how many do.

**The option, or columns?** Take the option when the map is only for looking and pressing. Take [the layout act](../../../../src/analysis/README.md#the-layout-a-position-is-data) and bind `x` and `y` when a position is something people work with: when it belongs in the record, when another view brushes or measures it, or when a person moves nodes.

Without the renderer it is `<VizNetwork node={boxNode()} layout={autoLayout(layered)} nodeChannels={{ subtitle: { field: 'what' } }} … />`. The name comes from `NetworkNode.label`, and the other columns are read from `NetworkNode.row`.

## Going inside a box

Things are inside departments, and departments inside areas. A press on a box opens the map inside it, and everything else on the page follows. Below is a whole page: a small shop, its departments, the things in them, and a list of faults. The two blocks are one program.

```html
<div id="shop"></div>
<ul id="faults"></ul>
```

`levels` names the columns that say what a row is inside of, outermost first. **A box is made from the values alone.** It then shows its name and how many it holds. A box with a status needs a row of its own, so say `boxRows: true`: a row whose key is its last level value describes that box.

```js
import { buildDashboard } from 'vizfootprint/def';

const things = [
  // the boxes, each with a row for how it is doing
  ['Front', 'Front', null, 'open', 'good'], ['Back', 'Back', null, 'one stopped', 'bad'], ['Bakery', 'Back', 'Bakery', 'one stopped', 'bad'],
  // the things in them, and a van that is in none
  ['door', 'Front', null, 'open', 'good'], ['till', 'Front', null, 'open', 'good'], ['oven', 'Back', 'Bakery', 'stopped', 'bad'],
  ['mixer', 'Back', 'Bakery', 'open', 'good'], ['shelf', 'Back', null, 'low', 'warning'], ['van', null, null, 'open', 'good'],
].map(([thing, area, dept, state, health]) => ({ thing, area, dept, state, health }));
const asks = [['door', 'till'], ['till', 'oven'], ['till', 'shelf'], ['mixer', 'oven'], ['oven', 'shelf'], ['shelf', 'van']].map(([from, to], at) => ({ ask: at + 1, from, to }));
const faults = [['The door sticks', 'door'], ['Too hot', 'oven'], ['Loud', 'mixer'], ['Light is out', 'shelf']].map(([fault, thing]) => ({ fault, thing }));

const session = buildDashboard({
  data: { things: { rows: things, key: 'thing', levels: ['area', 'dept'], boxRows: true }, asks: { rows: asks, key: 'ask' }, faults: { rows: faults, key: 'fault' } },
  defaultTable: 'things',
  actors: { shop: { actor: 'user' }, faults: { actor: 'user' } },
  encodings: [
    { viewId: 'shop', chartKind: 'network', channels: ['key'], layers: [
      { layerId: 'asks', table: 'asks', chartKind: 'network', channels: ['key', 'source', 'target'], initial: { key: 'ask', source: 'from', target: 'to' } },
      { layerId: 'things', table: 'things', chartKind: 'network', channels: ['key', 'status', 'tone'], initial: { key: 'thing', status: 'state', tone: 'health' } },
    ] },
    { viewId: 'faults', chartKind: 'table', channels: ['x'], layers: [{ layerId: 'list', table: 'faults', chartKind: 'table', channels: ['x'] }] },
  ],
  capabilities: [{ viewId: 'shop', canProbe: true, encodings: ['point', 'match', 'cell'] }],
  relations: [
    { from: { table: 'asks', column: 'from' }, to: { table: 'things', column: 'thing' }, end: 'source' },
    { from: { table: 'asks', column: 'to' }, to: { table: 'things', column: 'thing' }, end: 'target' },
    { from: { table: 'faults', column: 'thing' }, to: { table: 'things', column: 'thing' } },
  ],
}).createSession();
```

`networkMaps` knows which map the pick opens and brings the parts that draw it. Pass its whole state on as `maps`, each time it changes. Write `emission => view.emit(address, emission)` and not `void view.emit(address, emission)`: a map waits for the answer, so it can say a refusal and send a quick second key after the first.

```js
import { layered } from 'vizfootprint/analysis';
import { autoLayout, bindRenderer, boxNode, createSessionView, networkMaps, networkRenderer, selectionForView, sessionSource } from 'vizfootprint/ui';

const tables = { things, asks };
const view = createSessionView(sessionSource(session), { as: 'user' });
await view.refresh();
const maps = networkMaps(session, view, { views: { nodes: 'shop~things', edges: 'shop~asks' } });

const callbacksFor = address => ({ emit: emission => view.emit(address, emission), hover() {}, navigate() {}, reencodeRequest() {} });
const renderer = networkRenderer({ node: boxNode(), layout: autoLayout(layered), edgeKeyField: 'ask' });
const { view: chart } = bindRenderer(renderer, document.querySelector('#shop'), {
  viewId: 'shop', callbacks: callbacksFor('shop'), layers: { layerIds: ['asks', 'things'], callbacksFor },
});

async function update() {
  const { selections, views, encodings } = view.getState();
  const layers = views.find(({ viewId }) => viewId === 'shop').layers.map(({ layerId, table, ends }) => (
    { layerId, table, ends, encodings: encodings[`shop~${layerId}`], rows: tables[table], selection: selectionForView(selections, `shop~${layerId}`) }
  ));
  chart.update({ layers, maps: maps.getState(), rows: [], encodings: {}, selection: selectionForView(selections, 'shop'), hover: null, theme: {}, size: { width: 560, height: 420 } });
  const { rows } = await session.viewQuery({ viewId: 'faults~list' });
  document.querySelector('#faults').replaceChildren(...rows.map(({ fault }) => Object.assign(document.createElement('li'), { textContent: fault })));
}
const stop = maps.subscribe(update);
await update();
```

Import `vizfootprint/ui/styles.css` once. When the chart goes away, call `stop()`, `maps.dispose()` and `chart.unmount()`. In React it is `<VizNetwork maps={state} … />`, beside `layout` and the other props.

What a person can do on a map, with the pointer and with the keys, is [one table for every drawing](../../binding/network/README.md#going-inside-a-box). The path on top is part of the chart.

1. **Every step is one ordinary select, sent through the chart's own `emit`.** Undo, a step in time, a replay and the assistant go inside and out the same way, because the open map is worked out from the pick and kept nowhere.
2. **The answer comes late, and a person may be elsewhere by then.** A key or a press waits for the answer of the one before it. Then it is recorded only when the map stands as that step left it. A step in another chart, as a pick in a list, does not matter. After a step back in time, somebody else's step on this map, or another change of the dashboard it is not recorded, and the words say so. The keyboard goes along to the map that a step asked for, and to no other. Without an answer each key is sent at once.
3. **`maps` needs `layout`.** Without one the chart says so and draws nothing. The limits of 1,000 nodes and 4,000 lines count the open map, and a table may be larger.
4. **A line that stands for others** says how many: "stands for 3 lines". With kinds it has the look of a kind only when all of them have that kind. For edges of several kinds it is two thin lines side by side, the legend shows that line as `several kinds`, and its words count each kind.
5. **A box or a line fades only when nothing it stands for is left** by the other charts. **It is drawn as selected as soon as one thing it stands for is selected,** and its words say how many: "1 selected inside", "2 of them selected". A list that is left out ("all but the oven") draws nothing as selected, because nobody picked all the others.
6. **What a map cannot show is said:** an edge that is selected and not on it, a box that is gone, edges inside one box.
7. **While rows load the drawing stays its size, empty,** and the keyboard keeps its place. A read the session refused is said in the session's words, and no flat network is drawn in its place.
8. **A walk is not offered on a map.** An exported picture holds the open map and the legend, and not the path. What the path says of a selection that is not on this map stands under the picture.
9. **Nothing opens without a voice for the nodes layer,** and then no word promises it.

## Checks

`classic.bytes.test.tsx` holds the classic chart to the bytes of 11.2.0. `pictured.test.tsx` holds the new drawing to the classic one over 300 generated networks, and `domain.test.tsx` over 200 whose window is smaller than the data. `slots.test.tsx` holds what your own drawing can do wrong. `session.test.tsx` presses, walks, goes back in time and replays on one real session. `autoLayout.test.tsx` counts how often a layout runs and scrolls the frame. `letGo.test.tsx` lets go of a node and an edge on a real session, with a slow source and with a step back in between. `guide.test.ts` runs the page above, `inside.generated.test.tsx` walks random tables against a second, slower way to each map, `onMap.test.ts` checks over 4,000 random tables which mark of the host stands for which edge, `insideStates.test.tsx` holds the edge cases, `insideLate.test.tsx` steps back in time at every moment before an answer, and `noLevels.bytes.test.tsx` holds a dashboard without `levels` to its bytes. Four browser tests, `ui/gallery/networkArrows`, `ui/gallery/networkBoxes`, `ui/gallery/edgeKinds` and `ui/gallery/networkInside`, look at it in light, dark and forced colours.

Run `node_modules/.bin/vitest run ui/src/charts/VizNetwork ui/src/charts/VizNetwork.test.tsx` from the repository root.
