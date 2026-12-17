# The website

The home page and the guides of VizFootprint, built with [Astro](https://astro.build) and [Starlight](https://starlight.astro.build). It is private and is in no package.

Building this website requires Node.js 22.23.4 or newer for Astro and the checks that run TypeScript examples directly.

```sh
npm ci                # in the repository root first to build every public entry
cd docs-site
npm ci --install-links=false --ignore-scripts
npm run dev           # http://localhost:4321/vizfootprint/
npm run check         # runs every code sample and compares the pages with the library
npm run build         # writes dist/, collects third-party notices and checks the built pages
npm run check:live    # after a build: uses the live section in a real browser
npm run typecheck     # after a dev or build run, which write Astro's types
```

| Folder | What is in it |
| --- | --- |
| `src/pages/index.astro` | The home page, one section per file in `src/home/`. |
| `src/home/film/` | The opening animation. It is drawn from the scroll position and the rows in `src/home/flights.ts`. |
| `src/home/demo/` | The live section: two linked charts, a scripted agent and the story. The charts, the steps and the arrow are the library's own. |
| `src/home/neighbors/` | The [nearest neighbors demo](src/pages/neighbors.astro) uses `vizfootprint/interaction`. A worker times identical queries and checks every point ID before showing the results. |
| `src/content/docs/` | The guides. |
| `src/snippets/` | The code the pages show. Each file runs in a check. `shown.ts` cuts out the part a page prints. |
| `checks/` | `*.check.mjs` runs with `npm run check`, and `live.browser.mjs` with `npm run check:live`. They use the `jsdom` and `playwright-core` of the repository's root. |

## Rules

- **Code on a page comes from a file that runs.** Put it in `src/snippets/`, show it with `<Snippet>`, and add a check in `checks/code.check.mjs`.
- **A claim about the library is compared with the library.** Import names, tool names, links and counts are in `checks/claims.check.mjs`. Renaming one of these in the library fails this check until the page is right again.
- **Release links follow the package version.** `checks/pages.built.mjs` checks both install guides, the sitemap, canonical URLs, shared link previews and homepage metadata in the built site.
- **A number on a page is computed from the rows.** The flights are in `src/home/flights.ts`, with their source.
- **The agent on the home page is scripted.** It uses the same tools a model gets, and the page says that no model is called.
- **Motion is optional.** With reduced motion a reader gets one still picture per chapter. With no JavaScript the whole story is text.

## Choosing an install command

The site links only to the root package. The snippets import the same public paths as a consumer, including the lazy chart and Studio report in [the package guide](src/content/docs/packages.mdx). Keep `ON_NPM` in [packages.ts](src/docs/packages.ts) false until the package passes a clean installation from npm. The default instructions verify one release archive. Once the registry checks pass, enable the flag, run the site checks again and confirm both install pages show `npm install vizfootprint`.

## Going public

[`website.yml`](../.github/workflows/website.yml) builds and checks the site on every pull request and on `main`. It publishes only when someone runs it by hand from `main` (Actions, Website, Run workflow). Do that after a release, because the pages describe what a reader can install. GitHub Pages must be turned on once in the repository's settings, with GitHub Actions as the source.
