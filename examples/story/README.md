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
| The ladders, and one long loan | select the ladders | the timeline's shaded season, an arrow to the 61-day ladder, a shaded band over the limit |
| What the record shows | nothing new; the finding | the words cite the select commit, a saved selection and the second bookmark |

The four panels are:
- a histogram of days kept;
- a bar chart of loans by tool or branch;
- every loan by the day it went out, with three chart notes: a band over every loan kept past the limit, the shaded season, and an arrow to the longest loan. Each note's words and the arrow stand in empty space, never over a loan; the arrow stops short of its dot. The band reaches past the longest loan, so the plot does too (a note's value joins the axis), and the band labels hang in a row above every loan;
- a picture panel: a sketch map of the invented town (`sketch.svg`), with its alt text and source.

## How the words cite

Each beat's words are the dashboard's described caption. They are typed the way a person types a mention: `[words](#s3)` for a commit, `[words](@[a bookmark])` for a bookmark, and `[words](@[a saved selection])` for a saved selection. The library's own `parseLinks` reads them. The session's describe door refuses a citation that names nothing, so the build stops rather than ship a broken one. A count the words state at a commit carries a `rows` claim, which the library checks every time the story is read.

Every phrase about a **set of rows** ("some are kept past the limit", "the late ladders", "the late loans at Harbor") cites a saved selection.

## What links

The words and the charts are linked both ways, through the page's one dashboard hover (`lens.hover`, which `StoryPage` holds and hands to both lenses). The rows a phrase stands for are found from its ref alone: the session reads the rows its saved selection holds (`savedRows`), or the rows the selection in force at its step picks (`rowsAt`).

- **A phrase citing a saved selection** is a toggle button in the beat's words, and again as a numbered citation in the strip under the charts. Pointing at it, or focusing it, lights its rows on every chart that draws them: the histogram's bins, the bars and the timeline's points. A bar or a bin holding every one of its rows is outlined solid; one holding only some of them is dashed. A press keeps the rows lit; pressing again, or Escape, lets go.
- **Rows the live filter removed are said in words**, per view, in the phrase's tooltip and its `aria-description`: for example `on "Days each loan was kept" and "Every loan, by the day it went out" 15 of 39 rows are filtered out`. The phrase still lights every row it holds.
- **Pointing at a mark** (a bar, a bin or a point) marks the phrases about its rows: solid when the mark holds every row of the phrase, dashed when it holds only some, and said as `1 of 39 rows of this phrase are pointed at`.
- **A phrase citing a commit or a bookmark** is a click-to-seek link: a press moves the charts to that moment. Pointing at it lights the rows the selection in force at that moment picks, the same way: the last beat's "the … late ladders", citing the step that picked the ladders, lights those loans. A moment with no selection in force picks no rows, so "It is not volume" (the first look) lights nothing and says `pointing lights nothing: no selection was in force at this step`.
- **The picture panel** holds no rows. It is drawn under the same hover and stays unlit.
- **Hover is never recorded.** No pointing or press lands a commit.

Each bar and bin lists the ids of the rows it counts (`rowIds`), and each point is its row's id (`id`, the table's key), so the charts and the saved selections name rows the same way.

A saved-selection citation in the strip has no anchor. This is by the story lens's design: a saved selection is not a moment on the timeline, so there is nothing to seek to.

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
  - the page itself, opened from its own bytes in jsdom: the front matter, all four panels, each beat's chart state, a citation that seeks, and "explore from here";
  - the linking: each cited phrase is the right control, a saved phrase lights its rows on the bars, the histogram and the points but not the picture, a bar marks the phrases about its rows (`all` or `some`), the filtered-out rows are said, a commit phrase lights its step's rows, and a bookmark phrase whose moment selected nothing lights nothing.
- `story.smoke.test.ts` opens the same page in headless Chromium at 390, 800, 1024 and 1280 px and checks what only a layout shows: no sideways scroll, one column at phone width and two past it, no chart refused, every chart drawn inside its box, and no note's words, arrowhead or line, nor the warning badge, over a loan's dot. At 390 the timeline's plot is about 100 px wide, so its two band labels meet each other there and the season's label is cut at the plot's edge, with the chart's own warning saying so; they still cover no loan. The timeline shows its warnings behind a badge (`warningPlacement: 'badge'`): a frame's list stands above a plot that keeps the host's whole height, so in a panel of fixed height a list would push the plot out of the box.

## What it does not cover

The linking has not been run in a real browser by this example's tests (it was checked by hand in headless Chromium: hovering a phrase lit the marks, hovering a bar marked the phrases, and the console stayed clean). jsdom lays nothing out, so `story.test.ts` gives every element a fixed box and checks the layout only through the cascade: each chart's box does not flex, and the story lens asks for at least 240 px. The library's chart frame is `flex: 1`; in a panel with no height of its own, that left each chart a sliver. The browser check measures the widths and the notes, not scrolling feel or the dark theme.
