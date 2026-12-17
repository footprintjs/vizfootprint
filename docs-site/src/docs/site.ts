/** Shared by Starlight guides and the custom Astro pages. */
export const site = 'https://footprintjs.github.io';
export const base = '/vizfootprint';
export const image = `${site}${base}/social.jpg`;
const alt = 'The VizFootprint floor: a dashboard, its context ledger and an agent, joined by pipes.';
export const preview = [
  { property: 'og:image', content: image },
  { property: 'og:image:width', content: '1200' },
  { property: 'og:image:height', content: '630' },
  { property: 'og:image:alt', content: alt },
  { name: 'twitter:image', content: image },
  { name: 'twitter:image:alt', content: alt },
];
