/** The gallery, in the order people meet the parts: blocks, charts made of them, dashboards, stories. */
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
}

const READING = 'The kind, each axis and its range, and how many marks were drawn.';

export const GROUPS: readonly { readonly id: string; readonly title: string; readonly says: string; readonly pieces: readonly Piece[] }[] = [
  {
    id: 'blocks',
    title: 'Building blocks',
    says: 'The small parts. Use one on its own, or put a few together into a chart nobody has drawn before.',
    pieces: [
      { id: 'marks', name: 'Marks and a rule', says: 'Dots, stems, bars and a goal line on one shared plot. A shop with no number is listed as missing, not drawn at zero.', watch: 'Each layer is described on its own.' },
      { id: 'chips', name: 'Selection chips', says: 'What is picked, in words. Turn a pick into “everything but”, or take it away.', watch: 'Pick a bar, then press the chip. The filter line follows.', agent: true },
      { id: 'filter', name: 'Column filter', says: 'A condition on any column. The choices fit the type of the column.', watch: 'Set wait to more than 10. The chart and the filter line change together.' },
      { id: 'timebar', name: 'Time bar', says: 'Back, forward and play through the steps. Nothing is lost by going back.', watch: 'Pick two bars, then step back. The step line goes back too.', agent: true },
      { id: 'branches', name: 'Branch map', says: 'Go back and choose something else, and both ways are kept.', watch: 'Press a dot. The session is at that step again.' },
      { id: 'arrow', name: 'The agent’s arrow', says: 'It goes to the mark first, then presses it. You see what is about to happen.', watch: 'The step says who did it, and the reason.' },
      { id: 'reader', name: 'Data table', says: 'The numbers of the finished drawing, for a screen reader or for anyone.', watch: 'The table and the agent read the same drawing.', agent: true },
    ],
  },
  {
    id: 'charts',
    title: 'Charts',
    says: 'Made of those blocks. Press a mark in any of them, or let an agent do it.',
    pieces: [
      { id: 'bar', name: 'Bar', says: 'Amounts side by side. Press a bar to pick it.', watch: READING, agent: true },
      { id: 'grouped', name: 'Grouped bar', says: 'The same, split by a second column.', watch: 'A third line appears: what the colours stand for.', agent: true },
      { id: 'line', name: 'Line', says: 'A value through time, one line for each name. Press a line to keep it.', watch: 'The dates on the axis, from first to last.', agent: true },
      { id: 'histogram', name: 'Histogram', says: 'How a number is spread. Drag across the bars to pick a range.', watch: 'A range is kept as its two ends.', agent: true },
      { id: 'scatter', name: 'Scatter', says: 'Two numbers for each row. Drag a box around the dots you want.', watch: 'How many dots are drawn after a filter.', agent: true },
      { id: 'boxplot', name: 'Box plot', says: 'The middle half, the middle, and the ends of each group.', watch: READING, agent: true },
      { id: 'heatmap', name: 'Heatmap', says: 'A count for every pair, as a shade.', watch: 'Both sides of a cell are part of the pick.', agent: true },
      { id: 'map', name: 'Map', says: 'Your own shapes, coloured by a value. This town is made up.', watch: 'Places are named, so an agent can ask for one.', agent: true },
      { id: 'network', name: 'Network', says: 'What is joined to what. Press a dot to follow its lines.', watch: 'Dots and lines are counted.' },
      { id: 'table', name: 'Table', says: 'Rows are marks too. Press one to pick it everywhere.', watch: 'The columns on show, and how many rows.', agent: true },
      { id: 'candles', name: 'Candlestick', says: 'Open, high, low and close for each day. Up and down differ in shape, not only in colour.', watch: READING },
      { id: 'icons', name: 'Icon array', says: 'A part of a whole you can count.', watch: 'The amount and its unit.' },
      { id: 'headline', name: 'Headline number', says: 'One number, with the one it should be read against.', watch: 'Let the agent filter, and the number follows.', agent: true },
      { id: 'own', name: 'Your own drawing', says: 'A ring in plain SVG. Say what you drew and it has everything the others have.', watch: 'The description is the one this drawing gave.', agent: true },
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
