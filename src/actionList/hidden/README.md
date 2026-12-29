# Columns that an assistant must not read

`joinActionList(session, list, { hidden: ['pay'] })` keeps the values of a column from the assistant, in every table that has a column of this name, in small or capital letters. People see their charts as before.

- **In every answer** the values are covered: `{ field: 'pay', value: 'REDACTED' }`, and `REDACTED` in each row. The name stays, so an assistant knows that something is there and can say so. The same holds for the part of such an axis that a person zoomed to.
- **A call that names the column is refused** with `HIDDEN_COLUMN`, before anything reads it and before anybody is asked for a yes. Otherwise an assistant could guess a value and count the rows, sort by the column, or copy it into a new one with a calculation. So it also cannot clear a single pick on this column. `viz.clear_all` and a step back do that.
- **It runs no calculation that others made,** and adopts no path, as that makes the steps of others again. Such a calculation may read the column, and with one row picked, a mean is the value of that row. An assistant can declare one of its own.

It holds for the answers through the list and for `charts.port`. What your page gets stays whole: the session, the log, and `held.act` for the question to a person. Do not hand these to a model.

## What it cannot cover

- **What you or a person made out of it.** A column such as `pay_per_day` has a name of its own, and so has the mean of each day in a table of results. Hide these too.
- **Words.** A note, a title or a label that a person wrote is told as it stands, also with a value in it.
- **What follows from the rest.** An assistant learns how many rows a hidden pick keeps, and which ones they are.
- **The key of a table.** Its values are the names of the rows, and stand in many places.
- **A wrong name.** `hidden: ['pya']` hides nothing, and nobody tells you. Ask `charts.port.call('viz.rows', { table })` once and look (with `gestures: ['rows']`).

Where nobody may ever get a value out, do not give the table with it to a dashboard that an assistant uses.

## Files

| File | What is in it |
| --- | --- |
| [index.ts](index.ts) | the door: the same tools, with the two rules around them |
| [names.ts](names.ts) | the names, and how one is found in a text |
| [asked.ts](asked.ts) | whether a call names a hidden column |
| [runs.ts](runs.ts) | whether a call runs what others made |
| [cover.ts](cover.ts) | an answer with the values covered |

An answer that names a hidden column in `field`, `fields`, `column` or `target` keeps what [cover.ts](cover.ts) lists as telling no value. Everything else beside it is covered. So a new part of an answer is covered until somebody lists it.
