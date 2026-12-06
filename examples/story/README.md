# A scrolling story, in one file

**Example data, generated.** Every loan here comes from a seeded generator (`gen-data.mjs`, seed 20261206). The pattern the story finds was planted by that generator. Nothing here describes a real library, town or person.

This example builds a scrolling data story as ONE self-contained HTML file. The words of each beat sit beside four live charts, and the charts move to that beat's state as the reader scrolls. The page is made with the library's story page door: `StoryPage` (from the studio workspace's `story` entry) and the payload codec (`vizfootprint-ui/story/payload`). The log, the bookmarks and the saved selections are recorded by a real session, not written by hand.

It lives in `examples/`, beside the other consumer-side examples. It uses only the packages' public entry points. The one exception is the story page itself, which it reads from `studio/src`, because CI does not build that workspace.

## The question and the beats

*Who keeps the tools so long?* An invented tool library has three branches (North, Hill, Harbor). It lends six kinds of tool, and the limit is 14 days. The story has six beats, and each is a bookmark:

| beat | what the session does | what the charts show |
|---|---|---|
| The question | nothing yet | every loan; the synthetic-data sentence opens the words |
| A first look | bar chart regrouped by branch | volume is even across branches |
| Only the late loans | filter: days kept 15–61 | 53 of 801 loans kept; 39 went out from Harbor |
| Tool by tool, branch by branch | bars by tool, grouped by branch; the histogram overlaid by branch | grouped bars and overlaid outlines |
| The ladders, and one long loan | select the ladders | the timeline's shaded season, an arrow to the 61-day ladder, a text note on the limit |
| What the record shows | nothing new; the finding | the words cite the select commit, a saved selection and the second bookmark |

The four panels are:
- a histogram of days kept;
- a bar chart of loans by tool or branch;
- every loan by the day it went out, with three chart notes (a shaded region, an arrow with text, and a text note);
- a picture panel: a sketch map of the invented town (`sketch.svg`), with its alt text and source.

## How the words cite

Each beat's words are the dashboard's described caption. They are typed the way a person types a mention: `[words](#s3)` for a commit, `[words](@[a bookmark])` for a bookmark, and `[words](@[a saved selection])` for a saved selection. The library's own `parseLinks` reads them. The session's describe door refuses a citation that names nothing, so the build stops rather than ship a broken one. A count the words state at a commit carries a `rows` claim, which the library checks every time the story is read.

Every phrase about a **set of rows** ("some are kept past the limit", "the late ladders", "the late loans at Harbor") cites a saved selection. A planned change will light the marks a phrase names when a reader hovers it. That change is not part of this example and is not built here. Because each phrase already carries its selection's ref, that hover can find the rows from the ref alone.

A saved-selection citation shows in the beat's citation strip with no anchor. This is by the story lens's design: a saved selection is not a moment on the timeline, so there is nothing to seek to. Commit and bookmark citations do seek.

## Build it

```sh
npm run build && npm run build:ui     # the packages resolve to their built dist, as a consumer's would
npm run build:story                    # writes examples/story/dist/index.html (ignored by git)
npm run build:story -- path/to/out.html
node examples/story/gen-data.mjs       # regenerate data/loans.csv (--verify checks it)
```

The build acts the six beats on a session in Node (`author.mjs`). It encodes the log, bookmarks, saved selections and data with the payload codec (gzip, then base64). It bundles `entry.tsx` with esbuild, the bundler this repository already uses for its demo and gallery. Then it inlines all three into one document. The page is about 1.5 MB, and it loads nothing from the network.

## Files

- `loans.mjs` is the generator. It is pure, so the page can import its constants.
- `gen-data.mjs` writes `data/loans.csv` and checks it.
- `def.mjs` holds the dashboard definition, the chart notes, the picture and the synthetic-data sentence.
- `author.mjs` acts the beats and types their words.
- `entry.tsx`, `charts.tsx`, `whenFrame.tsx`, `sketchPanel.tsx` and `page.css` are the page. It follows light and dark themes and is readable at phone width.
- `build.mjs` makes the one file.
- `story.test.ts` and `openPage.fixture.ts` are the test. It builds the page in memory and checks:
  - the file: one document, no external URLs, at most 10 MB;
  - the synthetic-data sentence;
  - the beats, citations and claims;
  - the page itself, opened from its own bytes in jsdom: the front matter, all four panels, each beat's chart state, a citation that seeks, and "explore from here".

## What it does not cover

The page has not been run in a real browser by this example's test. jsdom lays nothing out, so the test gives every element a fixed box. It checks the layout only through the cascade: each chart's box does not flex, and the story lens asks for at least 240 px. The library's chart frame is `flex: 1`; in a panel with no height of its own, that left each chart a sliver. Real sizes, scrolling feel and the dark theme need a browser.
