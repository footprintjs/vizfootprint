# How linked charts, analysis and stories fit together

## The idea, as one loop

A person and an agent look at the same charts, and each can see what the other changed.

1. **A person drags across a chart.** The drag keeps a range of values.
2. **The linked charts answer.** One chart drops the rows outside the range (a *filter*). Another keeps every row and dims the ones outside (a *highlight*).
3. **The drag is recorded.** The library keeps a log. The drag becomes one entry in it, called a *commit*. The commit carries its *cause*: who asked, who computed it and the reason they gave.
4. **The agent asks what moved since its last look.** It gets the parts of the picture that changed, and a list of the parts that did not.
5. **The agent acts through a tool.** For example, it selects a bar.
6. **The screen shows the agent's act.** The selection enters the same log. Starting with 11.1.0, a local view follows the session automatically. For 11.0.0 or remote sessions, call `await screen.refresh()` after the change.

```mermaid
flowchart LR
  person["A person drags across a chart"] --> record[("The record: one commit per recorded act, with its cause")]
  record --> linked["Linked charts answer: one filters, one highlights"]
  record --> asks["The agent asks what moved since its last look"]
  asks --> acts["The agent acts through a tool"]
  acts --> record
  record --> screen["The screen draws both acts from the record"]
```

The example script under [What you can do today](examples.md#what-you-can-do-today) runs every step of this loop.

## Why charts need their own library

A library that only draws charts has no record of what a person did to the data. This one also does the data work, so each step can be recorded.

- **Interactions are connected.** A pick in one chart can drive another chart. It can filter it, highlight it, move the part of the chart it shows or outline the same value there. These connections are declared as data, so a person, an agent and a test all read the same rule.
- **There are many ways from data to a chart.** A table can be binned, grouped, ranked or summarised before it is drawn. Each column fits some positions on a chart and not others.
- **So the data work is built in.** The library reads the rows itself, in memory or in an optional DuckDB engine. It computes new columns and declared analyses, and it judges which column may sit on which axis. Each of these steps is declared as data that the library checks. A formula is parsed by the library and is never run as code.

Because the library does this work, each analysis, new column and change of axis is an act it can record. That record is what the agent reads and what a story later cites.

## Where it is going: data → research → story

The aim is one place where data becomes research, and research becomes a story whose words are linked to the charts. In that place the analysis tools sit beside the charts, so nobody has to generate code along the way. The record joins the three stages.

```mermaid
flowchart LR
  data["Data: tables, charts, analyses"] --> research["Research: a person and an agent explore"]
  research --> record[("The record of their acts")]
  record --> story["Story: words that cite the record"]
```

| Stage | Works today | Does not work yet |
|---|---|---|
| Data → chart | A dashboard declared as data. Rows read in memory or in DuckDB. New columns and declared analyses. A check of which column fits which axis. [Bounded live updates](../../src/live/README.md) supplied by the app. | Connecting to the stream and replaying missed events. |
| Research | Recorded acts by a person or an agent. Linked charts. A host can record table header sorts. Named paths through the history. Nine tools for an agent. | Hand zoom requires continuous axes. A standalone table keeps its sort locally. Going back, bookmarking and renaming a path add no commit. |
| Story | Words with an author. Notes whose phrases cite a commit, a bookmark or a saved selection (a set of filters kept under a name). Bookmarks and notes told as a story, act by act. | A missing or unverifiable citation cannot light a chart mark. |

[Not yet](limits.md#not-yet) lists the gaps, one line each.
