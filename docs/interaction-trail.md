# The interaction trail

VizFootprint writes down each thing that a person or an assistant does with the charts. This page says why that record is a tree, which folders keep it, and what it promises.

## A record without a plan

[FootPrintJS](https://github.com/footprintjs/footPrint) records a run of a plan. The plan, a flowchart, is there before the run, so the record of a run is a line: a start, some steps, an end.

Looking at data has no plan. You try something, look, go back, and try something else. So the record forks each time that somebody goes back and takes another step. It is a tree, and it keeps every path, also the ones that nobody took further. We call it an interaction trail.

The two records stay apart. A step on the charts can name the call of an assistant that made it, by its run and its call. [`why()`](../src/why/README.md) joins the two there and reads on in the other record. Where that evidence is missing or ambiguous, it says so and joins nothing.

## Three folders keep it

| Folder | What it holds |
| --- | --- |
| [`src/cause`](../src/cause/README.md) | Who asked for a step, and who worked it out. These are two questions: a person can ask for something that an assistant works out. |
| [`src/log`](../src/log/README.md) | The steps. Each names the one before it. Steps are added and never changed or removed. |
| [`src/branches`](../src/branches/README.md) | The names of the paths, beside the steps. A name can move to another step. From the steps alone it works out what stands on a path, what differs between two paths, and what it takes to bring a step from one to the other. |

`src/branches` imports nothing but the log, and a test holds it to that. The way the steps form a tree would suit any app. What a step holds, a pick on a chart or a column on an axis, is VizFootprint's own.

## What it promises

- **Steps are added, never changed.** To undo is a new step that says which one it takes back. Both stay.
- **How things stand is worked out from the steps.** There is no second copy of the picks, the axes and the words that could say something else. A calculated column is made again from the rows that are there when the session opens, so over other rows it has other values.
- **To act after going back starts a new path by itself.** It gets a name from what was done there.
- **A replay says that it is one.** Who asked and who worked it out stay as they were written.
- **Where a chart stands on the page is no finding.** Such a step is kept, and it never counts as a difference between two paths.
- **What cannot be done is answered in words.** A step that is not in the record, or a name that no path has, is refused with the reason.

## What it is not

- **It is not [FootTrail](https://www.npmjs.com/package/foottrailjs).** FootTrail keeps the list of what can be done on a whole page, and one line for each thing that was done. A line about a chart has names and no values, and a line about a button of your own holds what that button was given, unless your page says otherwise. The record here has the values of each step on the charts, so that it can be opened and replayed. [The two work together](../src/actionList/README.md).
- **It is not the count of tests.** [`src/fdr`](../src/fdr/README.md) keeps that, on top of these steps.
