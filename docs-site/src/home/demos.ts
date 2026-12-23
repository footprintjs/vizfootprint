/** The demos, twice over: by the subject someone cares about, and by the thing they want to see done. */
export const DEMO = 'https://footprintjs.github.io/vizfootprint-demos/';

interface Demo {
  readonly id: string;
  readonly h: string;
  readonly says: string;
  /** What to press first, in the words on the screen. */
  readonly press: string;
  /** The address under the demos. */
  readonly at: string;
  /** Data made up for the demo, and said so. */
  readonly sample?: boolean;
  /** Its picture in public/demos, with its size and what it shows. */
  readonly picture: { readonly file: string; readonly w: number; readonly h: number; readonly alt: string };
}
export interface Subject extends Demo {
  readonly subject: string;
}

export const SUBJECTS: readonly Subject[] = [
  {
    id: 'health', subject: 'Public health', h: 'Where is whooping cough reported most?',
    says: 'A year and a half of weekly disease reports from the CDC, on a map and a chart that answer each other.',
    press: 'Press Compare map, then Select Ohio.', at: 'nndss/',
    picture: { file: 'health', w: 1800, h: 1001, alt: 'A US map of reported pertussis cases beside a bar chart of diseases. A bar on top suggests Ohio, with 1,737 cases.' },
  },
  {
    id: 'biology', subject: 'Biology', h: 'Two proteins, holding on.',
    says: 'Turn the structure in 3D. The charts beside it read the same entry from the Protein Data Bank.',
    press: 'Press Open the example, then The complex, in three dimensions.', at: 'prot/',
    picture: { file: 'protein', w: 1560, h: 688, alt: 'A 3D ribbon drawing of two bound protein chains, one blue and one orange, on black.' },
  },
  {
    id: 'energy', subject: 'Energy', h: 'Who sends power to whom?',
    says: 'The US electric grid as a network, with its demand for every hour of three weeks.',
    press: 'Press a dot in the network. The hours follow.', at: 'grid/',
    picture: { file: 'grid', w: 1200, h: 1190, alt: 'A network of 70 grid authorities above a bar chart of authorities by region.' },
  },
  {
    id: 'education', subject: 'Education', h: 'Where do people go to study?',
    says: 'Schools, graduates and institutions in the United Arab Emirates, from published figures.',
    press: 'Press Map, then Show the highest.', at: 'education/',
    picture: { file: 'school', w: 1300, h: 1029, alt: 'Institutions by emirate as bars and on a map. Dubai has 51 of the 96.' },
  },
  {
    id: 'space', subject: 'Space', h: 'One planet, two answers.',
    says: 'Papers disagree on the size of the same planet. Follow each number back to its paper.',
    press: 'Choose two papers, then Replay this review.', at: 'exo/',
    picture: { file: 'space', w: 1300, h: 754, alt: 'Two published radii of one planet, each with its range of uncertainty.' },
  },
  {
    id: 'travel', subject: 'Air travel', h: 'Why was this flight late?',
    says: 'One bad day in the United States: 6,859 flights came in 15 minutes late or more. Follow a plane back through its day, to where the delay began, or to where the record stops.',
    // \u2060 keeps a line from ending inside 20–24
    press: 'Choose Las Vegas, then press 20–\u206024, then the 20:45 to St. Louis.', at: 'flights/',
    picture: { file: 'flights', w: 1716, h: 1268, alt: 'A US map with the way of one plane over seven flights, from Memphis to St. Louis. Beside it, how late each flight was, and how much of that came with the plane. Under the map, how often the record says where a delay began.' },
  },
  {
    id: 'software', subject: 'Software', h: 'What comes with one install?',
    says: 'Ask npm for one package, axios, and 25 more arrive. A box holds what is only there because of it.',
    press: 'Press form-data, then es-set-tostringtag.', at: 'install/',
    picture: { file: 'install', w: 1300, h: 930, alt: 'Packages as boxes and arrows. The box form-data is open, and shows what is only there because of it, with the size of each that states one.' },
  },
  {
    id: 'food', subject: 'Food safety', h: 'One bad batch. Who got it?',
    says: 'Guests fell sick at two shops. Follow the salad back to where it began, and then on to every shop that got it.',
    press: 'Press Station, then School, then River field.', at: 'recipes/recall/', sample: true,
    picture: { file: 'recall', w: 1300, h: 800, alt: 'Fields, kitchens, trucks and shops as boxes and arrows. River field is picked, and the six shops it reaches stand out.' },
  },
  {
    id: 'money', subject: 'Money', h: 'Four prices a day.',
    says: 'Open, high, low and close as candlesticks, with a line to measure them against.',
    press: 'Press a candle, then change its close.', at: 'recipes/prices/', sample: true,
    picture: { file: 'prices', w: 1200, h: 892, alt: 'Five days of candlesticks with the mean close drawn across them.' },
  },
  {
    id: 'city', subject: 'City life', h: 'Is there a bike left?',
    says: 'A bike-share station by the hour, made to be read by eye, by keyboard or by a screen reader.',
    press: 'Press 9 am, then View data table.', at: 'recipes/accessible/', sample: true,
    picture: { file: 'bikes', w: 1300, h: 809, alt: '13 of 20 bikes as a row of squares, beside 22 rides started today.' },
  },
];

const SHOT = { w: 1200, h: 765 };

export const ABILITIES: readonly { readonly title: string; readonly items: readonly Demo[] }[] = [
  {
    title: 'With an agent',
    items: [
      { id: 'pointing', h: 'See what it is about to press', says: 'An arrow goes to the mark on the chart, and names it.', press: 'Choose a region, then Point on chart.', at: 'recipes/binding/', sample: true, picture: { file: 'point', ...SHOT, alt: 'An arrow with a label on a bar chart of orders by region.' } },
      { id: 'frameworks', h: 'Change the agent, keep the chart', says: 'AgentFootprint, Strands, LangChain, LangGraph or Mistral over one map.', press: 'Press LangChain, then Compare map.', at: 'nndss/', picture: { file: 'frames', ...SHOT, alt: 'The disease map with LangChain chosen at the top.' } },
    ],
  },
  {
    title: 'With your hands',
    items: [
      { id: 'paths', h: 'Go back, and try another way', says: 'Both ways are kept. Move between them and compare.', press: 'Press East & West, then Back, then West & South.', at: 'recipes/binding/?history', sample: true, picture: { file: 'paths', ...SHOT, alt: 'Three steps in a row above a chart, with the second path open.' } },
      { id: 'network', h: 'See what stops when one thing stops', says: 'A small café as boxes and arrows. Press a box, then ask what leads to it and what it reaches.', press: 'Press What this reaches. Then press Lunch tray, and What leads here.', at: 'recipes/network/', sample: true, picture: { file: 'network', ...SHOT, alt: 'A café as boxes and arrows. The water filter is picked, and the 11 things it reaches stand out.' } },
      { id: 'finding', h: 'Reopen a finding as it was', says: 'Save what you found. Reopen it later and the map is back at that moment.', press: 'Pick a state, press Save finding, then move the year.', at: 'nndss/?example=replay', picture: { file: 'replay', ...SHOT, alt: 'Ohio picked on a map, with its 1,737 cases saved as a finding.' } },
      { id: 'area', h: 'Draw a filter on a map', says: 'A box, a lasso or a circle. The list beside it follows.', press: 'Press Lasso, draw around a few states, then Apply filter.', at: 'nndss/?example=filter', picture: { file: 'area', ...SHOT, alt: 'A US map with box, lasso and radius tools under it.' } },
      { id: 'sheets', h: 'Keep more than one page open', says: 'Cases, weekly and reporting as sheets, side by side when you want.', press: 'Press Split view.', at: 'nndss/?workspace=1', picture: { file: 'sheets', ...SHOT, alt: 'A dashboard with three sheets along the top.' } },
    ],
  },
  {
    title: 'With your code',
    items: [
      { id: 'libraries', h: 'Keep the chart library you have', says: 'The same dashboard in D3, visx, ECharts and Highcharts.', press: 'Press ECharts, then Highcharts. Nothing else changes.', at: 'recipes/binding/', sample: true, picture: { file: 'point', ...SHOT, alt: 'One bar chart with a button for each of four chart libraries.' } },
      { id: 'shapes', h: 'Draw any shape', says: '37 custom charts, from a Sankey to a 3D scatter.', press: 'Pick a shape on the left, then a mark.', at: 'recipes/catalog/', sample: true, picture: { file: 'shapes', ...SHOT, alt: 'A 3D scatter chart with four points standing on a floor.' } },
      { id: 'week', h: 'Show one week eight ways', says: 'Area, spline, waterfall, treemap and more. The day you picked stays picked.', press: 'Press Thu, then change the chart.', at: 'recipes/custom/', sample: true, picture: { file: 'week', ...SHOT, alt: 'Five days of sales as a treemap, with Thursday picked.' } },
      { id: 'engine', h: 'Know where a large query runs', says: 'In memory, in the browser’s own database, or on your server. You see the plan first.', press: 'Press 5M rows, and read the plan.', at: 'nndss/?example=engine', picture: { file: 'engine', ...SHOT, alt: 'Choices of table size, and the plan for each.' } },
    ],
  },
];

/** The rest, for someone who wants to see everything. */
export const ALSO: readonly (readonly [name: string, at: string])[] = [
  ['Selection, context and replay', 'recipes/selections/'],
  ['Themes and M4 sampling', 'recipes/selections/#live'],
  ['Choose a chart for UAE graduates', 'education/explore/#graduates'],
  ['CDC dashboard · open Chart ideas', 'nndss/'],
  ['Conversation Dashboard and Story', 'recipes/conversation/'],
  ['Zoom dates and select a team', 'recipes/calendar/'],
  ['Chart execution lab', 'recipes/execution/'],
  ['Sales by month', 'recipes/'],
  ['Low to high', 'recipes/ranges/'],
  ['Map examples', 'nndss/?example=counts'],
  ['Change the year', 'nndss/?example=period'],
  ['Preview a group', 'nndss/?example=groups'],
  ['Institutions by emirate', 'education/explore/'],
];
