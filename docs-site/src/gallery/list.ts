/** The gallery, in the order people meet the parts: blocks, controls, charts, charts of your own, networks, maps, dashboards, stories. */

/** The made-up tables an example stands on: a café’s orders, or how its kitchen makes the drinks. */
export type World = 'cafe' | 'kitchen';
export interface Piece {
  /** The example's file, and its address. */
  readonly id: string;
  readonly name: string;
  readonly says: string;
  /** What to look for in the strip underneath. */
  readonly watch: string;
  /** The button that lets an agent make a pick. */
  readonly agent?: boolean;
  readonly wide?: boolean;
  /** The café, when it says nothing. */
  readonly world?: World;
}

const READING = 'The kind, each axis and its range, and how many marks were drawn.';

export const GROUPS: readonly { readonly id: string; readonly title: string; readonly says: string; readonly pieces: readonly Piece[] }[] = [
  {
    id: 'blocks',
    title: 'Building blocks',
    says: 'What every chart is made of: axes, dots, bars, a line to drag across. Put a few together and you have a chart.',
    pieces: [
      { id: 'axes', name: 'Axes', says: 'An empty plot. Change the longest wait, and the steps stay round numbers.', watch: 'The range of y follows, before a single mark is drawn.' },
      { id: 'dots', name: 'Dots on axes', says: 'Two axes and a circle for each order: a scatter plot, from parts. Press a dot to pick its drink.', watch: 'A chart made of parts is told about like any other.', agent: true },
      { id: 'drag', name: 'Drag to pick', says: 'Drag across, and the ends snap to real orders.', watch: 'The pick is kept as a range of minutes.' },
      { id: 'marks', name: 'Marks and a rule', says: 'Dots, stems, bars and a goal line on one plot. A shop with no number is shown as missing, not drawn at zero.', watch: 'Each layer is described on its own.' },
    ],
  },
  {
    id: 'controls',
    title: 'Controls',
    says: 'For the person and the agent: what is picked, what happened, and how to go back.',
    pieces: [
      { id: 'chips', name: 'Selection chips', says: 'What is picked, in words. Turn a pick into “everything but”, or take it away.', watch: 'Pick a bar, then press the chip. The filter line follows.', agent: true },
      { id: 'filter', name: 'Column filter', says: 'A condition on any column. The choices fit the type of the column.', watch: 'Set wait to more than 10. The chart and the filter line change together.' },
      { id: 'timebar', name: 'Time bar', says: 'Back, forward and play through the steps. Nothing is lost by going back.', watch: 'Pick two bars, then step back. The step line goes back too.', agent: true },
      { id: 'record', name: 'The record', says: 'Every step in a table: who did it, what changed, and the reason they gave.', watch: 'Step back. The table keeps every row, and marks where you stand.', agent: true },
      { id: 'branches', name: 'Branch map', says: 'Go back and choose something else, and both ways are kept.', watch: 'Press a dot. The session is at that step again.' },
      { id: 'arrow', name: 'The agent’s arrow', says: 'It goes to the mark first, then presses it. You see what is about to happen.', watch: 'The step says who did it, and the reason.' },
      { id: 'reader', name: 'Data table', says: 'The numbers of the finished drawing, for a screen reader or for anyone.', watch: 'The table and the agent read the same drawing.', agent: true },
    ],
  },
  {
    id: 'charts',
    title: 'Charts',
    says: 'Ready-made, from those blocks. Press a mark in any of them, or let an agent do it.',
    pieces: [
      { id: 'bar', name: 'Bar', says: 'Amounts side by side. Press a bar to pick it.', watch: READING, agent: true },
      { id: 'grouped', name: 'Grouped bar', says: 'The same, split by a second column.', watch: 'A third line appears: what the colours stand for.', agent: true },
      { id: 'line', name: 'Line', says: 'A value through time, one line for each name. Press a line to keep it.', watch: 'The dates on the axis, from first to last.', agent: true },
      { id: 'histogram', name: 'Histogram', says: 'How a number is spread. Drag across the bars to pick a range.', watch: 'A range is kept as its two ends.', agent: true },
      { id: 'scatter', name: 'Scatter', says: 'Two numbers for each row. Drag a box around the dots you want.', watch: 'How many dots are drawn after a filter.', agent: true },
      { id: 'boxplot', name: 'Box plot', says: 'The middle half, the middle, and the ends of each group.', watch: READING, agent: true },
      { id: 'heatmap', name: 'Heatmap', says: 'A count for every pair, as a shade.', watch: 'Both sides of a cell are part of the pick.', agent: true },
      { id: 'table', name: 'Table', says: 'Rows are marks too. Press one to pick it everywhere.', watch: 'The columns on show, and how many rows.', agent: true },
      { id: 'candles', name: 'Candlestick', says: 'Open, high, low and close for each day. Up and down differ in shape, not only in colour.', watch: READING },
      { id: 'icons', name: 'Icon array', says: 'A part of a whole you can count.', watch: 'The amount and its unit.' },
      { id: 'headline', name: 'Headline number', says: 'One number, with the one it should be read against.', watch: 'Let the agent filter, and the number follows.', agent: true },
    ],
  },
  {
    id: 'custom',
    title: 'Custom charts',
    says: 'Nobody ships the chart you have in mind? Draw it from the blocks above. Say what you drew, and picks, steps and the agent all work.',
    pieces: [
      { id: 'dumbbell', name: 'Dumbbell', says: 'The fastest, the middle and the slowest wait of each drink. A scale, an axis, lines and dots.', watch: 'The same lines as a ready-made chart.', agent: true },
      { id: 'layers', name: 'Bars with a line', says: 'Two charts in one frame, each on its own scale. Are the busy hours the slow ones?', watch: 'Both layers are told about, each with its own range.', agent: true },
      { id: 'own', name: 'Your own drawing', says: 'A ring in plain SVG. Say what you drew and it has everything the others have.', watch: 'The description is the one this drawing gave.', agent: true },
    ],
  },
  {
    id: 'networks',
    title: 'Networks',
    says: 'Things, and the lines between them. Some call it a graph. Start with dots and lines, and end with boxes you can go into.',
    pieces: [
      { id: 'network', name: 'Dots and lines', says: 'What is joined to what. Press a dot to follow its lines.', watch: 'Dots and lines are counted.' },
      { id: 'arrows', name: 'Arrows', says: 'Which way it goes. Point at a line to see how much goes along it, or press it.', watch: 'A line can be picked too: it is a row of its own table.', world: 'kitchen', agent: true },
      { id: 'kinds', name: 'Kinds of lines', says: 'Each kind has its own line, so nothing hangs on colour. Press a kind in the legend.', watch: 'The kinds are named, and each is counted.', world: 'kitchen', agent: true },
      { id: 'layouts', name: 'Three layouts', says: 'Two tables are enough: the chart finds the places. Pick a thing, then change the layout.', watch: 'The pick stays, and no step is added.', world: 'kitchen', agent: true },
      { id: 'boxes', name: 'Boxes', says: 'What each thing is, how it is doing, and what is left. A state has a sign and words, not only a colour.', watch: 'The agent is told which columns the boxes show.', world: 'kitchen', agent: true, wide: true },
      { id: 'reach', name: 'What it reaches', says: 'The milk is gone. What stops? Follow the arrows on, or back to where they began.', watch: 'The question is kept as one step, with everything it found.', world: 'kitchen', agent: true },
      { id: 'drawn', name: 'Your own pictures', says: 'Say a size and draw each thing in SVG. The chart finds the places and the lines, and takes the presses and keys.', watch: 'The agent reads the same as for plain boxes.', world: 'kitchen', agent: true },
      { id: 'inside', name: 'Go inside a box', says: 'A box can hold things, and other boxes. Press one to open it. The other chart follows, and the path leads back.', watch: 'An open box is an ordinary pick, kept as a step like any other.', world: 'kitchen', agent: true, wide: true },
    ],
  },
  {
    id: 'maps',
    title: 'Maps, layer by layer',
    says: 'Start with coloured areas. Add roads, places and names on top. Or leave the flat page and turn the globe.',
    pieces: [
      { id: 'map', name: 'Coloured areas', says: 'Your own shapes, coloured by a value. This town is made up.', watch: 'Places are named, so an agent can ask for one.', agent: true },
      { id: 'gaps', name: 'Zero and missing', says: 'Say the values are measurements, and a zero and a missing number are drawn apart.', watch: 'Tick the box. The count of left-out areas follows.' },
      { id: 'maplayers', name: 'A map with layers', says: 'Areas, roads, shops and names, each a layer you can turn off. Zoom in, and all of them stay in place.', watch: 'Let the agent filter. The areas and the shops both answer.', agent: true },
      { id: 'globe', name: 'Globe', says: 'The world by hours of daylight. Drag to turn it, change the month, press a country.', watch: 'Countries on the far side are counted as left out.', wide: true },
    ],
  },
  {
    id: 'dashboards',
    title: 'Dashboards',
    says: 'Charts that answer each other. A pick in one is a filter for the rest.',
    pieces: [
      { id: 'linked', name: 'Three linked charts', says: 'No wiring. Pick a drink, then a shop, then a range of waits.', watch: 'One pick, and every chart says what it shows now.', agent: true, wide: true },
      { id: 'cockpit', name: 'A whole dashboard', says: 'Charts, chips and a time bar in one frame. People can move and enlarge the charts, and that is remembered.', watch: 'Both charts are described, whichever one is large.', agent: true, wide: true },
    ],
  },
  {
    id: 'stories',
    title: 'Stories, slides and articles',
    says: 'The steps you keep become something to share. Each sentence still opens the chart it came from.',
    pieces: [
      { id: 'story', name: 'Story', says: 'Kept steps, in order, beside a chart that goes with them.', watch: 'Open a part. The session moves to its step.' },
      { id: 'slides', name: 'Slides', says: 'One step to a slide, with arrow keys.', watch: 'Each slide is a step, so the chart is never a picture of itself.' },
      { id: 'article', name: 'Article', says: 'A blog paragraph an agent wrote. Press an underlined word to see the proof.', watch: 'The step behind the word is named.' },
    ],
  },
];

export const PIECES = GROUPS.flatMap(({ pieces }) => pieces);
/** What a search engine shows for a piece's own page. */
export const describe = ({ says }: Piece) => `${says} Live, with its code and what an agent reads.`;

/** More shapes, each drawn with plain SVG and described in the same way. They live with the demos. */
export const SHAPES = 'https://footprintjs.github.io/vizfootprint-demos/recipes/catalog/';
export const MORE: readonly (readonly [id: string, name: string])[] = [
  ['bubble', 'Bubble'], ['bullet', 'Bullet'], ['pareto', 'Pareto'], ['errorbar', 'Error bars'], ['signed', 'Signed stacks'], ['percent', '100% stacks'], ['variwide', 'Variable width'],
  ['xrange', 'Time intervals'], ['timeline', 'Timeline'], ['streamgraph', 'Streamgraph'], ['gauge', 'Gauge'], ['solidgauge', 'Solid gauge'],
  ['sankey', 'Sankey'], ['arcdiagram', 'Arc diagram'], ['dependencywheel', 'Dependency wheel'], ['organization', 'Organization'], ['treegraph', 'Tree'], ['sunburst', 'Sunburst'], ['packedbubble', 'Packed bubbles'],
  ['bellcurve', 'Bell curve'], ['contour', 'Contour'], ['tilemap', 'Tile map'], ['polygon', 'Polygon'], ['vector', 'Vector'], ['windbarb', 'Wind barbs'], ['wordcloud', 'Word cloud'],
  ['item', 'Item'], ['pictorial', 'Pictorial'], ['variablepie', 'Variable pie'], ['venn', 'Venn'], ['funnel', 'Funnel'], ['pyramid', 'Pyramid'],
  ['columnpyramid', 'Column pyramids'], ['cylinder', 'Cylinders'], ['funnel3d', '3D funnel'], ['pyramid3d', '3D pyramid'], ['scatter3d', '3D scatter'],
];
