/** The four layers of How it works, bottom to top. Each picture is a still of the floor, by night (public/how-it-works/<id>.webp) and by day (<id>-day.webp). */
export type Layer = { id: 'data' | 'visual' | 'context' | 'tools'; name: string; h: string; s: string; picture: { w: number; h: number; alt: string } };

export const STILLS: readonly Layer[] = [
  {
    id: 'data',
    name: 'Data layer',
    h: 'Your rows, and your picks.',
    s: 'The data stays in your app. A pick is kept next to it: what was picked, by whom, and why, when a reason is given. Nothing here needs an agent.',
    picture: { w: 1560, h: 1000, alt: 'The Data board with four drinks, their orders and waits, beside the Picks board: filter none, picked nothing, by nobody yet, why none given.' },
  },
  {
    id: 'visual',
    name: 'Visual layer',
    h: 'The dashboard draws the data.',
    s: 'Charts, bars, axes, and what is picked. You work on it by hand, as on any dashboard. The agent is an addition, not a need.',
    picture: { w: 1560, h: 1150, alt: 'The Dashboard board with two charts: wait in minutes by drink, and orders by shop. A person stands beside it.' },
  },
  {
    id: 'context',
    name: 'Context layer',
    h: 'What the agent may read.',
    s: 'Built from the data and from what was drawn: the data version, the step, the charts, the range, the pick. When the data or the screen changes, your app refreshes it, so the agent does not read a stale one. It takes no AI call. Your app decides what goes in.',
    picture: { w: 1260, h: 1020, alt: 'The Context ledger: data version 2, step s2, charts 2 with 7 bars, wait 0 to 11.4 minutes, picked Mocha. The person and the agent hold hands in front of it.' },
  },
  {
    id: 'tools',
    name: 'Tool layer',
    h: 'What the agent may do.',
    s: 'The agent acts on the same screen through the tools you hand it. Each pick, filter or analysis it makes is a step, kept with who did it and the reason it gave, so a person can read it back.',
    picture: { w: 1980, h: 900, alt: 'The agent stands at the dashboard, joined to it by a long pink pipe: its tools. A pointer presses the Mocha bar, and the context ledger beside it reads picked Mocha.' },
  },
];
