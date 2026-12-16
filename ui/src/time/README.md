# time — the time-travel bar

`<TimeTravelBar>` is the cockpit's strip over the commit log. It renders a `TimeTravelModel`. The step buttons and the rail keep their positions as the count grows, you move through the past and you return to now.

[History Binding](../history/README.md) exports the same model and actions for custom controls.

## How the time bar works

| layer | file | job |
|---|---|---|
| data logic | [`model.ts`](../history/model.ts) · `timeTravelModel` | Everything the bar shows, derived once from commits, cursor, head and bookmarks: the steps, who wrote each one (`stepWriter`), the step in view (`explore.at`), how far behind now it is (`explore.behind`), the flags, and the bookmark tour (`present`). No React, no styling, no words. It composes the step rules (`vizfootprint/session`) and the bookmark rules ([`presentBookmark.ts`](../history/presentBookmark.ts)) and restates neither. |
| words | `railWords.ts` | Every sentence the bar says, from the model: the slider's value text, a tick's and a flag's hover text, "n steps behind now", why Present is off. |
| rules | `rail.ts`, `railKeys.ts` | `railPlace` and `railIndexAt` (a step's place on the rail and back), `railKeyTarget` (where a key goes). Pure functions, no React. |
| door | `useTimeTravel.ts` · `TimeTravel`, `useTimeTravel`, `timeTravelOf` | `TimeTravel` is the interface: a model, `viewingPast` and five actions, each handing back what the session said. `useTimeTravel(view)` is the adapter that fills it from a session view. |
| layout | [timeBarLayout](timeBarLayout.ts) | Places the controls using the measured space, menu and path. The number of steps never determines the width. |
| component | `TimeRail.tsx`, `TimeTravelBar.tsx` | Draw the model. They import no rule of the log and derive nothing from it. |

Behind the head, the "n steps behind now" chip names each table whose count
the session could not judge, on hover and in its screen-reader text. For an
unfamiliar reason it says, for example, *Rows in "sales" are not judged here:
reason not stated.* With no entry it says the ordinary past-position sentence.
`useTimeTravel` carries the adapter's known list and optional complete list
straight to the bar.

Why: a consumer can keep the data logic and draw their own bar, or keep the bar
and feed it from their own store.

### Use the bar over a session view

```tsx
const time = useTimeTravel(view);
<TimeTravelBar {...time} />
```

### Keep the data logic, draw your own bar

```tsx
const { model, onSeek } = useTimeTravel(view);
<ol>
  {model.explore.bars.map((bar) => (
    <li key={bar.id} aria-current={bar.cursor ? 'step' : undefined} onClick={() => onSeek(bar.target ?? bar.id)}>{bar.label}</li>
  ))}
</ol>
```

A rail of your own buttons should still be one stop in the tab order:
`railTabStop(ids, focusedId, model.explore.stop)` names the one button that
takes Tab, and `railKeyTarget(count, index, key)` moves along them.

### Keep the bar, bring your own store

```tsx
const model = timeTravelModel({ commits, cursor, head, bookmarks, pathCount, pathName });
<TimeTravelBar model={model} onSeek={mySeek} onStepBack={myBack} onStepForward={myForward} />
```

### What the model will not pretend

- **A cursor that is not in the log.** The model draws the head's lineage, marks
  no bar as the cursor, and sets `coverage.cursorMissing`. The rail's sentence
  then says "the cursor is not among the recorded steps". The bar used to draw
  no bars at all and say "no commits yet" over a log that had some.
- **A cursor with no bookmark at or behind it.** `present.index` is the first
  bookmark and `present.exact` is false. Known limit, kept from before: the
  first stop is not computed to be the nearest, and "next" therefore skips it.
- **A writer the record does not name.** `stepWriter` says `unknown`, and the
  rail draws a hollow dotted tick. It is never drawn as a person's.
- **A count it cannot make.** `explore.behind` is `null` when the cursor or the
  head is not on the rail; the chip then says "Viewing the past", with no number.
- **A log with steps and no lineage to draw** (no head, no cursor). The rail
  says so. "No commits yet" is said only of an empty log.

## The rail

The rail is one WAI-ARIA slider. With a step in view its range is 1 through the number of steps, and its current value is the displayed step. When steps exist but the cursor is absent or missing from the recording, its minimum and current value are both 0. The text says “No step in view”, and the rail draws no playhead. Home or End still requests a real step. An empty rail has no slider. The accessible value names the writer and any bookmark. The description explains the keyboard controls. When no step is in view it also says so, including whether the cursor is missing from the recording.

- **Ticks.** One per step, placed by `railPlace(index, count)`. A person's step is a short grey tick. An agent's step is a taller tick in the accent colour. The system's step is a short darker tick. A step whose writer is not recorded is a hollow dotted tick. Hover a tick for its place, its writer, its commit and its intent.
- **Flags.** A bookmark is a small amber flag above the step it names. The step is `bookmarkTarget`'s answer, the same one the slideshow seeks. Hover a flag for its names.
- **The playhead** marks the step in view. While viewing the past, the steps after it are dimmed and "now" is a hollow dot at the end of the line.
- **Keys.** Left and Down go one step back, Right and Up one step on, Page Down and Page Up ten steps (`RAIL_PAGE`), Home and End to the first and the last step. Each key seeks at once, as a slider's keys change its value. With Alt, Ctrl or Meta held a key is the browser's and the rail leaves it alone. A key the rail handles goes no further up the page. Each press starts at the displayed step. If the view refuses a seek or its answer is still pending, pressing End again requests the same last step.
- **Pointer.** Press anywhere on the rail to seek to the nearest step (`railIndexAt`); drag to scrub. The rail captures the pointer, so a drag that leaves it still scrubs.
- **The rail draws one path.** When it is not the whole story, the right side says so (`railScope`: "3 of 7 steps · path “b”").

The greys and the accent are the `--vzf-rail-*` dials on `.vzf-rail`, each read from a theme token, so both themes follow.

## The right side

**Now** marks the current step. Behind it, the same space holds **Return to now** and the distance in steps. When space is tight, the button reads **Now** and keeps its full name and distance for assistive technology and on hover. A missing step shows a dash. A host can also provide the path control (`pathPill`) and **Present** (`onPresent`). Present explains why it is unavailable when this path has no bookmark. While `presenting`, **Stop presenting** replaces it and the bookmark button is off.

## Present

The bar does not run the slideshow. **Present** calls the host's `onPresent`; the host draws the show (the cockpit's `slideshow`, see `layout/README.md`) from `model.present` and sets `presenting`. **Stop presenting** calls `onStopPresenting`.

Bookmarks are ordered along the presented lineage (root → tip, see [`presentBookmark.ts`](../history/presentBookmark.ts)), never by arrival.

**Which commit a bookmark names is answered in exactly one place**, and [`presentBookmark.ts`](../history/presentBookmark.ts) is it: `bookmarkTarget(record)` for a record you already hold, `bookmarkRefTarget(bookmarks, ref)` for the id a note's `@[bookmark]` link carries (a label is accepted second, for words written before bookmarks had ids). They are one rule called two ways. A consumer that finds the record itself and reads `.commitId` off it has written a second, different resolver: for a legacy `bookmark:` commit `commitId` is the ACT of naming and `at` is the moment NAMED. The rail's flags and the slideshow use the one rule.

The bar uses its own available width. Below 720 CSS pixels, Present, the path control and the path description move into the cockpit's Dashboard menu when available. Below 260 pixels the bookmark action joins them. Return to now and Stop presenting stay on the bar. The step count shortens below 410 pixels and moves under **Now** below 350 pixels. The slider still supplies it in words. A standalone bar without a menu keeps its controls and wraps them below the rail.

## One control style

Every button in the bar is a `.vzf-control`: 36px high, 8px radius, one hover, one focus ring, one pressed look, light and dark from the theme tokens. `.vzf-control-icon` is the square icon form, `.vzf-control-primary` the one strong action (Return to now), `.vzf-control-quiet` a low one.

## Known UIs it follows

Video player control bars (the scrubber, the playhead, step buttons beside it), version history in Figma and Google Docs (named versions on a list of steps, "restore" as an explicit act), the Chrome DevTools performance overview (a strip with marks you press or drag to move through time), and the WAI-ARIA slider pattern for the keys and the words.

## Not here, on purpose

The bar never records anything itself: every gesture is a call the host turns into a commit through the adapter.

## Show only the steps the viewer navigates

```tsx
const time = useTimeTravel(view, { skip: commit => internalIds.has(commit.id) });
<TimeTravelBar
  {...time}
  showBookmark={canName}
  buttonProps={{
    back: { 'data-testid': 'previous-finding', 'aria-label': 'Previous finding' },
    bookmark: { name: 'save-finding' },
  }}
/>
```

The optional `skip` function also works on `timeTravelModel` and the second
argument of `timeTravelOf`. Supply a stable, pure predicate over already
authorized commits. Do not remove records from the input log. The rail traces
the actual branch, then filters its bars. Arrows, page keys, Home, End, drag,
back and forward target the same visible steps. With a custom store, wire
`onSeek` to the real commit reader.

Words left off the rail belong to the step they were written at. A note, a
caption or a bookmark moves no mark, so standing on one is standing at that
step: the playhead is there, and the first press back moves the charts. Going
to a step lands on its `target`, after the words written at it, so they stay
with it when the next act starts a new path. A link or a bookmark can name the
step itself. `wordsAhead` then says that its words are still ahead: the bar
does not read “Now”. A press on that step goes on to them, as forward and End
do from the newest step. A key that goes back never does.

Any other hidden commit changed something, and words before the first visible
step have none to belong to, so each has a place of its own. The
bar says which visible step it comes after (“After 7 of 7”), the rail says it
is hidden and leaves the playhead off, and the bar still reads “Now” when that
commit is the newest one. The next arrow requests the nearest
visible step in that direction. A wholly hidden path has no slider. Named
bookmark tours and Return to now retain their explicit original targets.
Hiding a rail step does not control access to it.

Use `buttonProps` for `back`, `forward`, `bookmark`, `present`, `stop` and
`now`. Each accepts `name`, `data-testid` and `aria-label`. Set
`showBookmark={false}` to hide naming in both wide and compact layouts.

`onNameBookmark(label)` may return a refusal sentence or
`{ ok: false, sentence }`, synchronously or by promise. The modal keeps the
name editable and announces the reason. Return `{ ok: true }` on success.
Legacy callbacks returning nothing or an incidental value such as the
length from `label => names.push(label)` still close the modal. A returned
string is a refusal message. If a callback saves a name and returns that
name, use `label => { save(label) }` to discard it. Native session
views pass through the actual outcome. For a polling endpoint returning
a JSON dispatch result use `createSessionView(source, { bookmarkReplies: true })`.
The default polling protocol keeps its existing fire-and-refresh behavior.
