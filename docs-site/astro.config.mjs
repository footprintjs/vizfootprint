import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import starlight from '@astrojs/starlight';
import { site, base, preview } from './src/docs/site.ts';

const repo = 'https://github.com/footprintjs/vizfootprint';

export default defineConfig({
  // These two must match the GitHub repository's name and owner.
  site,
  base,
  devToolbar: { enabled: false },
  vite: {
    build: { license: { fileName: 'bundled-licenses.json' } },
    // The packages come from this checkout, so React has to be found once.
    resolve: { dedupe: ['react', 'react-dom'] },
    server: { fs: { allow: ['..'] } },
  },
  integrations: [
    react(),
    starlight({
      title: 'VizFootprint',
      description: 'Charts that people and AI agents think on together.',
      favicon: '/favicon.svg',
      head: preview.map((attrs) => ({ tag: 'meta', attrs })),
      social: [{ icon: 'github', label: 'GitHub', href: repo }],
      customCss: ['./src/styles/docs.css'],
      sidebar: [
        { label: 'Start', items: ['start', 'ideas', 'inside', { label: 'Components, live', link: '/components/' }, { label: 'Features and demos', link: '/features/' }] },
        { label: 'Guides', items: ['agent', 'frameworks', 'on-screen', 'one-list', 'your-charts', 'calculations', 'history'] },
        { label: 'Good to know', items: ['accountability', 'accessibility', 'packages', 'limits'] },
      ],
    }),
  ],
});
