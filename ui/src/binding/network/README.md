# Draw your own network

**Experimental.** Draw the nodes and the edges with the tool you know: SVG, D3, React or a canvas. The library places the nodes, leads the lines, finds what is under the pointer, moves with the arrow keys and turns each gesture into a recorded step. The assistant reads what you drew in words. You write one function that paints.

The blocks below are one program. It draws a small bakery.

## 1. The two tables

One row per node, one row per edge. A key is a text, a number or a `Date`, of the same type in both tables. Give an edge a key too, so a person can select one line and not all lines between two nodes.

```js
import { buildDashboard } from 'vizfootprint/def';

const items = [{ item: 'flour' }, { item: 'water' }, { item: 'dough' }, { item: 'bread' }];
const steps = [
  { step: 1, uses: 'flour', makes: 'dough' },
  { step: 2, uses: 'water', makes: 'dough' },
  { step: 3, uses: 'dough', makes: 'bread' },
];
const session = buildDashboard({
  data: { items: { rows: items, key: 'item' }, steps: { rows: steps, key: 'step' } },
  defaultTable: 'items',
  actors: { recipe: { actor: 'user' } },
  // one chart with two layers. They are addressed as recipe~items and recipe~steps
  encodings: [{ viewId: 'recipe', chartKind: 'network', channels: ['x', 'y'], layers: [
    { layerId: 'items', table: 'items', chartKind: 'point', channels: ['x', 'y'] },
    { layerId: 'steps', table: 'steps', chartKind: 'line', channels: ['x', 'y'] },
  ] }],
  capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'match', 'cell', 'neighbourhood'] }],
  relations: [ // `end` says which way an edge points. Leave both out when it points no way
    { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, end: 'source' },
    { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, end: 'target' },
  ],
}).createSession();
```

## 2. The picture

```js
import { layered } from 'vizfootprint/analysis';
import { networkOf, networkPicture } from 'vizfootprint/interaction';

const columns = { key: 'item', source: 'uses', target: 'makes', edgeKey: 'step' };
const network = networkOf(items, steps, columns, { directed: true }); // an edge points from `source` to `target`
if ('rejected' in network) throw new Error(network.rejected);

const size = { width: 90, height: 34 };
const places = layered.place({ nodes: network.nodes.map(() => size), edges: network.edges, directed: true });
const picture = networkPicture(network, places.map(place => place && { ...place, ...size }));
```

`layered` reads from top to bottom and `grid` in rows and columns. Any other places will do, one for each entry of `network.nodes`. That list can be shorter than your table, because a row with no key is left out. A node with no place is `null` or `undefined`. It is not drawn, and it is counted. Pass `{ around: true }` as a third argument to lead lines around the nodes in their way.

The direction is said twice: by `end` on the relations, for the walks, and by `directed` here, for the arrows and the words. Nothing compares the two, so change them together.

## 3. Your drawing

The only part that knows your tool. The page has two elements: the drawing, and the line a screen reader reads out.

```html
<svg style="width: 100%; max-height: 80vh"></svg>
<p role="status"></p>
```

Draw the edges, then the nodes over them. The `viewBox` holds every node, with a margin for the lines beside them.

```js
import { networkSelected } from 'vizfootprint/ui/binding';

const svg = document.querySelector('svg');
const margin = 24;
const xs = picture.nodes.flatMap(({ x, width }) => [x - width / 2, x + width / 2]);
const ys = picture.nodes.flatMap(({ y, height }) => [y - height / 2, y + height / 2]);
const [left, top] = [Math.min(...xs) - margin, Math.min(...ys) - margin];
svg.setAttribute('viewBox', [left, top, Math.max(...xs) + margin - left, Math.max(...ys) + margin - top].join(' '));

const show = { frame: undefined, state: { area: [] } };

function draw() {
  const { frame, state: { focused, area } } = show;
  const selected = networkSelected(frame);
  const nodes = frame.picture.nodes.map(mark => {
    const { node, key, x, y, width, height } = mark;
    return `<g transform="translate(${x - width / 2},${y - height / 2})">
      <rect width="${width}" height="${height}" fill="${selected(mark) ? 'gold' : 'white'}" stroke="black" stroke-width="${focused?.node === node ? 4 : 1}"/>
      <text x="${width / 2}" y="${height / 2 + 4}" text-anchor="middle">${key}</text></g>`;
  });
  const edges = frame.picture.edges.map(mark => {
    const { edge, path, arrow } = mark;
    return `<g stroke="${selected(mark) ? 'orange' : 'gray'}" stroke-width="${focused?.edge === edge ? 4 : 1}">
      <path d="${path}" fill="none"/><path d="M${arrow.map(({ x, y }) => `${x},${y}`).join('L')}Z"/></g>`;
  });
  const outline = area.map(({ x, y }) => `${x},${y}`).join(' ');
  svg.innerHTML = `${edges.join('')}${nodes.join('')}<polygon points="${outline}" fill="none" stroke="black"/>`;
}
```

Escape names before you write them as markup when they come from outside your app.

## 4. The pointer, the keys and the words

```js
import { bindNetwork } from 'vizfootprint/session';
import { bindChartContext, createDashboardContext, networkSurface, selectionForView, setDashboardPosition } from 'vizfootprint/ui/binding';
import { createSessionView, sessionSource } from 'vizfootprint/ui/session';

const views = { nodes: 'recipe~items', edges: 'recipe~steps' };
const act = bindNetwork(session, { views, columns });
const context = createDashboardContext(); // what the assistant reads
const status = document.querySelector('[role=status]'); // what a screen reader says

const surface = networkSurface(svg, {
  label: 'Recipe',
  act: (gesture, picture) => act(gesture, picture, { requestedBy: 'user', computedBy: 'user' }),
  say: words => { status.textContent = words; },
  sink: bindChartContext(context, { viewId: 'recipe' }),
  onState: state => { show.state = state; draw(); },
});

const view = createSessionView(sessionSource(session), { as: 'user' });
function update() {
  const { selections, cursor } = view.getState();
  const selection = selectionForView(selections, views.nodes), edgeSelection = selectionForView(selections, views.edges);
  setDashboardPosition(context, { dataVersion: 'spring', cursor });
  show.frame = { network, picture, columns, title: 'Recipe', selection, edgeSelection };
  draw();
  surface.show(show.frame);
}
const stop = view.subscribe(update);
await view.refresh();

function remove() { // when the drawing goes away
  stop();
  surface.dispose();
}
```

Call `surface.show` after every completed draw, and `surface.show({ unavailable: 'loading' })` while there is nothing to draw. It passes the same reason on to the person and to the assistant. `surface.dispose()` ends the sink too, so a drawing that comes back needs a new surface and a new `bindChartContext`.

The surface hands `act` the picture the gesture was made on, so the step names the node that was pressed, also when another picture has been drawn since. For a "clear" button of your own, call `act({ kind: 'clear' }, undefined, cause)`. Return what `act` answers, and a refusal is said. When it fails, the person hears that it is not known whether the step was recorded, because the answer may be lost and the step not. The error goes on to `reportError`.

The element can be an SVG, a canvas or a box around either. An SVG is read in its own units, so it may be scaled. For anything else a pixel of the picture is a CSS pixel of the element. A press on a `<button>`, a link, a label, a field or editable text inside the element is left to it. Put any other control beside the element and not in it: a `role` says nothing here, because a drawing may give one to its own marks.

## What a person can do

| Pointer | Keys | What is recorded |
|---|---|---|
| press a node or an edge | Enter or Space | it is selected. Again lets it go |
| Shift, Ctrl or ⌘ and press a node or an edge | Shift and Enter | it joins what is selected, or leaves it |
| Alt and press a node | Alt and Enter | the walk around that node, one step |
| Alt and press an edge | Alt and Enter | it is selected, as without Alt |
| draw an area, with `mode: 'lasso'`, `'box'` or `'radius'` in the frame | none | the nodes in it |
| press empty space | Delete or Backspace | everything selected here is let go |
| move over a mark | the arrow keys, Home, End | nothing |

1. **The drawing is one tab stop.** Right follows an edge and then lands on its target. Left goes back. Up and Down go to the mark beside it. Escape steps back from an edge, and gives up an area that is being drawn. [Where each key goes](../../../../src/network/picture/README.md#where-a-key-goes).
2. **The words say where the keyboard is.** The first time they also say what is drawn and what is not. When the focus comes before the network does, they say why, and introduce the drawing once it is there. A walk and a clear are said too. Pass `nameOf` in the frame when the key is not the name a person knows.
3. **Some gestures record nothing:** a press that moves or that began elsewhere, a pinch, an area given up, a press on empty space with nothing selected, and one with Shift, Ctrl or ⌘. In an area mode, a press with one of these keys takes the one mark under it. On a Mac, Ctrl and a press opens the menu.
4. **`onState` tells you what to show:** the mark under the pointer, the mark the keyboard is on, and the corners of the area so far. None of it is recorded, and the assistant never reads it.
5. **Another walk is one line in `act`.** For all that is made from a node: `act: (gesture, picture) => act(gesture.kind === 'walk' ? { ...gesture, walk: { derivation: 'downstream' } } : gesture, picture, cause)`.
6. **An edge with no key of its own is selected by its two ends, one pair at a time.** Every edge that names the same two ends in the same order comes with it, and Shift, Ctrl or ⌘ adds nothing there.

## Going inside a box

**Experimental.** Pass a map as the frame's `network` ([mapAt](../../../../src/network/README.md)), its picture, and `boxes: networkBoxes`, and the same surface goes inside boxes. `networkBoxes` holds all that is said of a box and how the keys go through the maps, so a page without boxes does not load it. A map without it is refused.

| Pointer | Keys | What is recorded |
|---|---|---|
| press a box | Enter or Space | its level is selected, so its map opens. A box with nothing inside is selected by its key |
| press a node beside the map | Enter or Space | it is selected, so its own map opens |
| press the selected node again | Enter or Space | it is let go. The map stays |
| press empty space | Delete or Backspace | a selected line is let go first, then what is selected on this map. The map stays |
| none | Alt and Up | one map up |

A walk, an area and a press on a line that stands for others record nothing, and say so.

1. **The keyboard goes along with the person's own step, and with nobody else's.** It goes only to the map that step asked for. It goes to the first mark inside, to the box they came from, or to the node beside that they pressed. When the map changes for another reason (an undo, a step in time, the assistant, a press on the path), it stays on its mark while that is drawn. A step that failed is over at once, and one that `act` answers nothing for is over with the next draw. The surface never takes the page's focus.
2. **When the map changes, the words say where the person is** and how much is here: "Back of house. 2 boxes here, 2 beside, 3 lines."
3. **A box says what a press does:** "Bakery, 2 inside, press to open". One that cannot open says why, and the way out.
4. **A line that stands for others says how many,** and how many of them are selected. `networkSelectedInside(frame)(mark)` answers that number, for a line and for a box. `<VizNetwork>` draws both as selected when it is not 0, except for a list that is left out.
5. **What is selected and cannot be seen is named:** "The edge from oven to shelf is still selected." Every edge that is no line of the map is counted, each reason on its own. When somebody else picks such a thing while the map stays, that sentence is said once.
6. **`nameOf(key, path)`** gets the way in as its second argument when the key is a box, since two boxes may have one name. `wordsOf`, all a node says by itself, is also asked for a box that has a row of its own. A box made from values has no row, and says its name.
7. **A double click opens one map.** Its second press falls on the map that opened under the pointer and was not meant for it, so it is not recorded and nothing is said.

### A whole page

A small shop: its departments, the things in them, who asks whom, and a list of faults that follows. The blocks are one program.

```html
<div id="path"></div>
<svg id="shop" style="width: 100%; max-height: 70vh"></svg>
<p id="said" role="status"></p>
<ul id="faults"></ul>
```

`levels` names the columns that say what a row is inside of, outermost first. Write `null` where a row has none, since the first row says which columns there are. The faults follow through their relation.

```js
import { buildDashboard } from 'vizfootprint/def';

const things = [
  ['door', 'Front of house', null], ['till', 'Front of house', 'Sales'], ['oven', 'Back of house', 'Bakery'],
  ['mixer', 'Back of house', 'Bakery'], ['shelf', 'Back of house', 'Store room'], ['van', null, null],
].map(([thing, area, dept]) => ({ thing, area, dept }));
const asks = [['till', 'oven'], ['till', 'shelf'], ['oven', 'shelf'], ['mixer', 'oven'], ['van', 'shelf']].map(([from, to], at) => ({ ask: at + 1, from, to }));
const faults = [['The door sticks', 'door'], ['Too hot', 'oven'], ['Light is out', 'oven'], ['No receipt paper', 'till'], ['Loud', 'mixer']].map(([fault, thing]) => ({ fault, thing }));

const session = buildDashboard({
  data: { things: { rows: things, key: 'thing', levels: ['area', 'dept'] }, asks: { rows: asks, key: 'ask' }, faults: { rows: faults, key: 'fault' } },
  defaultTable: 'things',
  actors: { shop: { actor: 'user' }, faults: { actor: 'user' } },
  encodings: [
    { viewId: 'shop', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'things', table: 'things', chartKind: 'point', channels: ['x', 'y'] },
      { layerId: 'asks', table: 'asks', chartKind: 'line', channels: ['x', 'y'] },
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

`networkInside` answers the map that the pick opens, or why there is none. `placesOnMap` places it, with the boxes beside it along the edge.

```js
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { layered, placesOnMap } from 'vizfootprint/analysis';
import { networkPicture } from 'vizfootprint/interaction';
import { bindNetwork } from 'vizfootprint/session';
import { NetworkPath } from 'vizfootprint/ui';
import { networkBoxes, networkInside, networkSelected, networkSurface, selectionForView } from 'vizfootprint/ui/binding';
import { createSessionView, sessionSource } from 'vizfootprint/ui/session';

const views = { nodes: 'shop~things', edges: 'shop~asks' };
const columns = { key: 'thing', source: 'from', target: 'to', edgeKey: 'ask' };
const cause = { requestedBy: 'user', computedBy: 'user' };
const mark = { width: 136, height: 40 };

const svg = document.querySelector('#shop');
const path = createRoot(document.querySelector('#path'));
const show = { frame: undefined, state: {} };

function draw() {
  const { frame, state: { focused } } = show;
  const selected = networkSelected(frame);
  const lines = frame.picture.edges.map(line => {
    const { rows } = frame.network.edges[line.edge]; // only a line that stands for others has them
    return `<g stroke="currentColor" stroke-width="${focused?.edge === line.edge || selected(line) ? 4 : rows ? 2.5 : 1}">
      <path d="${line.path}" fill="none"/><path fill="currentColor" d="M${line.arrow.map(({ x, y }) => `${x},${y}`).join('L')}Z"/></g>`;
  });
  const boxes = frame.picture.nodes.map(node => {
    const { box, beside } = frame.network.nodes[node.node];
    return `<g transform="translate(${node.x - mark.width / 2},${node.y - mark.height / 2})">
      <rect width="${mark.width}" height="${mark.height}" rx="${box ? 0 : 20}" fill="${selected(node) ? 'gold' : 'white'}" stroke="currentColor"
        stroke-width="${focused?.node === node.node ? 4 : 1}" ${beside ? 'stroke-dasharray="4 3"' : ''}/>
      <text x="${mark.width / 2}" y="25" font-size="13" text-anchor="middle" fill="black">${node.key}${box ? ` (${box.inside})` : ''}</text></g>`;
  });
  svg.innerHTML = lines.join('') + boxes.join('');
}

const view = createSessionView(sessionSource(session), { as: 'user' });
const inside = networkInside(session, view, { views }); // the relations say which way an edge points
const bound = bindNetwork(session, { views, columns });
const act = (gesture, picture) => bound(gesture, picture, cause);
const surface = networkSurface(svg, {
  label: 'Shop', act, sink: undefined, // no assistant reads this page
  say: words => { document.querySelector('#said').textContent = words; },
  onState: state => { show.state = state; if (show.frame) draw(); },
});

async function update() {
  const now = inside.getState();
  if (now.status !== 'ready') return surface.show({ unavailable: now.status === 'refused' ? now.rejected : 'loading' });
  const placed = placesOnMap(now.map, { size: { width: 560, height: 380 }, sizes: now.map.nodes.map(() => mark), layout: layered });
  if ('rejected' in placed) return surface.show({ unavailable: placed.rejected });
  const { selections } = view.getState();
  show.frame = {
    network: now.map, boxes: networkBoxes, columns,
    // a line from a box beside may have a node in its way, so lines go around
    picture: networkPicture(now.map, placed.places.map(place => place && { ...place, ...mark }), { around: true }),
    selection: selectionForView(selections, views.nodes), edgeSelection: selectionForView(selections, views.edges),
  };
  svg.setAttribute('viewBox', `0 0 ${placed.width} ${placed.height}`);
  draw();
  surface.show(show.frame);
  path.render(createElement(NetworkPath, { frame: show.frame, act, first: 'The shop' }));
  const { rows } = await session.viewQuery({ viewId: 'faults~list' });
  document.querySelector('#faults').replaceChildren(...rows.map(({ fault }) => Object.assign(document.createElement('li'), { textContent: fault })));
}
inside.subscribe(update);
await view.refresh();
```

Import `vizfootprint/ui/styles.css` once for the look of the path. When the drawing goes away, call `inside.dispose()`, `surface.dispose()` and `path.unmount()`.

What the other charts see is the pick. **Looking inside filters them.** If a chart should not follow, set its link to none, for `point` and for `match`.

### The path on top

`<NetworkPath frame={frame} act={act} />` of `vizfootprint/ui` shows the way in: All, Back of house, Bakery. Give it the frame the surface was shown and the surface's own `act`. It keeps no place of its own. Its stylesheet is `vizfootprint/ui/styles.css`, and `first` names the first step.

1. A press on a step is one act: that map opens with nothing selected on it. While that act is under way, the same press does nothing. A refusal is shown in its own words.
2. A path of more than four steps keeps the first and the last two. One button opens it in full, and it stays open.
3. **The pressed step keeps the focus** and becomes the last one. When the focused button goes away, the focus goes to the last step, or to the first hidden one after a long path is opened. It never falls out of the page, and is not taken from another part of it.
4. The path says why a pick shows the first map ("Bakery is not in the table now.") and names a selected edge that is not on this map. Both can be let go there.

For another tool, `networkSteps(frame)` answers the steps and the notices as plain data. Each holds its words and the gesture for `act`.

## What the assistant reads

`networkDescription` puts a frame into words for the [dashboard context](../../chartContext/README.md), and the surface commits it for you. It names the three columns, says what is selected, and counts what is drawn and what is not. Each reason is counted on its own, for example `nodesWithoutKey`, `edgesWithoutNode` or `nodesOverlapping`, and one that is not there counts 0. `edgesBehindNodes` is there whenever you asked for lines to go around, also when it is 0. `nodesSelected` and `edgesSelected` count what is selected among the marks that are drawn. `selectedNodesNotInTable` and `selectedEdgesNotInTable` count what is selected and no longer in the table. The second is left out while an edge row is not drawn because an end is missing, since that row may be the selected one.

On a map with boxes `openMap` names the open boxes, and the counts say how many boxes, nodes and marks beside there are and why an edge row is not a line here. `selectedBoxesNotInTable` counts the picked boxes that are gone while others are there.

No count carries a name. The names in a selection are values, so `createDashboardContext({ includeValues: false })` keeps them out, and `openMap` with them. It keeps the counts out too, all but how many marks were drawn and left out.

`networkNotes(frame)` gives the same reasons to a person as short sentences. Show them beside the drawing.

## Point at a mark

Pass `locate: { nodes, edges }`, one `locatePort()` of `vizfootprint/ui` for each layer, and a node or an edge is found on screen by the text of its key. A node answers with its box and an edge with its middle. A mark that another one covers there answers `not-answered`, and an edge with no key cannot be asked for.

To show an assistant's step there, hand the ports to the arrow's lookup ([from a recorded act to a placement](../../pointer/README.md#from-a-recorded-act-to-a-placement)). A walk is recorded on the edges and pressed on a node, so the edges' view also says where the nodes are: `nodes: { viewId: 'items', field: 'item' }`.

## The files

| File | Its one job |
|---|---|
| [surface.ts](surface.ts) | the pointer, the keyboard, and what is said when |
| [outline.ts](outline.ts) | the corners of the area being drawn |
| [place.ts](place.ts) | from the page to the picture and back |
| [description.ts](description.ts) | the words for the assistant |
| [words.ts](words.ts) | the words for a person |
| [steps.ts](steps.ts) | the path as steps, for [NetworkPath](../../panels/NetworkPath.tsx) or a path of your own |
| [boxes.ts](boxes.ts) | what knows boxes, as one thing a frame brings along |
| [mapChosen.ts](mapChosen.ts) | which marks of a map are selected, and what is selected and not on it |
| [mapWords.ts](mapWords.ts), [mapDetails.ts](mapDetails.ts) | a map in words, for a person and for the assistant |
| [trail.ts](trail.ts) | where the keyboard goes when the map changes |
| [counted.ts](counted.ts) | a number in a sentence |
| [chosen.ts](chosen.ts) | which marks are selected, for the drawing and for the words |
| [frame.ts](frame.ts) | what one completed draw is |

[The same network in React, D3 and on a canvas](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/demo/network/README.md) · Run `npx vitest run ui/src/binding/network`.
