# One list of actions for the whole page

**Experimental.** What is here may still change in a minor release.

Some pages have one list of everything that can be done on them, for the people and for the assistant, and it writes a line for each thing that was done. `joinActionList` brings the charts of a dashboard into that list.

```js
import { createActions, createTrail } from 'foottrailjs';
import { joinActionList } from 'vizfootprint/action-list';

const list = createActions(createTrail()); // the list of your page, and the trail of what was done
const charts = joinActionList(session, list);

const agent = list.agent({ kind: 'agent', run: 'run-1' });
agent.look('viz.dispatch');                // how things are, and all that this action takes
await agent.ask('viz.dispatch', { verb: 'select', viewId: 'bars', field: 'day', value: 'Tue' });
```

An assistant has to look before it asks. A plain `look()` tells what can be done here, the charts too, and leaves out a form that is very long: the one of `viz.dispatch`, and the one of `viz.declare_analysis` on a page that brings many calculations. So it looks for such an action by its name once, or the list says no.

A line can then say:

```text
You        picked something on the chart "bars"
Assistant  picked something on the chart "bars", with your yes
```

The list and the trail are [FootTrail](https://www.npmjs.com/package/foottrailjs)'s. VizFootprint requires it, and `npm` brings it along. Your page makes the list, so its buttons and other libraries stand in the same one. [A program that ships with the package](../../examples/action-list.mjs) has a button, a click, an assistant, a no, a yes and the way out.

## What happens then

- **An assistant asks through the list.** `charts.names` are the tools that do something: six, and up to ten with [your options](../agent/README.md). The session judges each call exactly as before, and its answer is the answer.
- **It looks through the list too.** The tools that only look, such as `viz.whats_here`, stand in the list with `looks` in place of `run`. They leave no line and need no yes. An assistant has no screen: with `gestures: ['rows']` in your options it can read the rows behind a chart (`viz.rows`).
- **Give it a way back.** What a person can undo with a click, an assistant needs in the list too: `gestures: ['rows', 'step', 'clear_all']`.
- **`charts.port` is the door without a list,** as `vizAsTools` makes it. The long text for a model is there, in `charts.port.tools()`, under the same names.
- **A person clicks on a chart as before.** Nothing stands between the click and the session, and nothing here can stop it. The list hears of each commit a moment later. A click that the session refuses makes no commit, so the list hears nothing of it.
- **A button of yours calls `session.dispatch`,** as a chart does, with a `cause` that says a person did it. The list hears of that too. It does not go through the actions in the list. They are for an assistant and their commits say so, so for anybody else they are refused.
- **To go back in time is told too.** The list cannot see who does that. It hears that nobody knows, unless an assistant did it with a call of its own. Several moves at one moment are one line, for the place where they end.
- **New rows are told too,** when `refresh()` has brought them. The list hears which tables have them, and the version that the source gave them. It does not hear the rows, nor who brought them. Rows that stand in the definition never change.
- **The first line is `joined`,** with the place where the dashboard stands, all that stands there, and the version of its rows. A saved session that you open later (`session.replay`) is one line too, for the place where it ends. The list hears that nobody knows who did it.
- **The last line is `left`,** when you call `charts.leave()`. It says that all of this is gone. So the next dashboard in this place begins with nothing. Give no action of your page the name `left`, as its lines would look the same.
- **The session saves what it always saved.** Two things differ. A call without a name gets one, and its commits carry it. And of two calls with one name, the second is refused while the first is at work.

## A person says yes first

Nothing here asks for a yes. Whether an act needs one is a rule of your page, and FootTrail asks by it (`confirm`). The question has to be about what will happen, so the call is held first, and the held call goes to the list in place of the input. `charts.holding(agent, run)` does that. It gives the same assistant, and each of its calls is held when its turn comes. `run` is the name that the list knows it by. It has `look` and `turn`, which is all that FootTrail's `agentTools` needs. It has no `ask`:

```js
const agent = charts.holding(list.agent({ kind: 'agent', run: 'run-1' }), 'run-1');
agent.look('viz.dispatch');
const answers = await agent.turn([{ ask: 'viz.dispatch', input }], askThePerson);
```

The rule of your page then reads the call with `charts.held(input)`, and not the input itself. A model can write something that only looks like a held call, and `held` gives nothing back for that. So ask where it gives nothing, and a yes for it is refused:

```js
const confirm = ({ input }) => {
  const held = charts.held(input);
  if (!held) return 'This call was not held.';                                      // nothing passes without a question
  return held.status === 'ready' && held.approvable === true && question(held);     // your words, or false for no question
};
const mine = { ...list, add: (name, action) => list.add(name, action.looks ? action : { ...action, confirm }) };
const charts = joinActionList(session, mine);
```

The list keeps the question as plain data. A held call writes itself down as the names in it, without a value. To hold one yourself: `await charts.hold('viz.dispatch', input, { runId: 'run-1' })`, with the run of your assistant. Without it the call counts for no run, and the list refuses it from an assistant that has one.

- The yes is good for this held call only, once, and only while the dashboard stands where it stood when the call was held. A yes for anything else is refused. A held call that needs no yes goes by the same rule, though Viz itself would still land some of these.
- When your page puts another calculation under the same name meanwhile (`session.registerAnalysis`), the yes is refused. [What counts as the same one](../agent/README.md#a-persons-yes-or-no-on-a-held-call).
- When a path that a held call brings over (`viz.paths` with `adopt`) has other steps by then, or another path got its name, the yes is refused. [How to show the steps, and where such a yes ends](../agent/README.md#a-persons-yes-or-no-on-a-held-call).
- An assistant can want several things at once. Hold each one when its turn comes, and not all of them before the first: that one moves the dashboard, so the yes for a call that was held before it is refused.
- **After a yes the rest of that turn is mostly `not done`.** A person can take a long time, so the assistant gets a new look first, and asks for the rest in its next turn. The call after the yes was held by then, as `holding` cannot know that the list stops there. If Viz refused it, that refusal stands in `gaps()`.
- New rows do not end a yes: it would count for what the call gives with them. So put into your question what stands on them, such as how many rows it is about, or `viz:data:sales` from the state of your list. The list asks again when the yes comes, and sees another question then. Otherwise hold the call again when you bring new rows.
- A no ends the held call, whoever tries it later. The session keeps it in `gaps()`, where a person said it and the call could have landed a commit.
- An assistant cannot make a held call. It is known by the object itself, or by a name that is new for each one and counts only beside the words it was written down with, in the run it was held for.
- Nobody is asked about a call that cannot land any more, or that Viz refuses as things stand.
- `approvable` is `false` for a call that lands no commit. There is nothing to say yes to. Hand it in without one.
- **So nobody is asked about a way back to an older pick.** `viz.step`, `viz.fork` and another path land no commit. Where that matters, forbid them with a `check` beside your `confirm`:

  ```js
  const goesBack = (held) => held?.status === 'ready' && held.approvable === false;
  const onlyForward = (action) => ({ ...action, check: (question) => action.check?.(question) || (goesBack(charts.held(question.input)) && 'Only a person does this.') });
  ```

  This stops all that lands no commit, so also a bookmark, a list of the paths (`viz.whats_here` names them too), a `navigate` to a view, and `viz.clear_all` where nothing is picked.
- After a call that was not done, the list tries none of the rest of that turn. Where that was one of `charts.names`, `holding` holds none of the rest either, and your rule is not asked.
- Has the call a name? `holding` hands it on. With `hold`, say it in both places: `{ toolCallId, runId }` there, and `call` where you ask.
- Land it through the list alone. One that the page landed by itself was told already, and the list can write it a second time.

## What the list hears

| About | It may write down | It is not told |
| --- | --- | --- |
| what was asked | the act, and the view or calculation it is on. For a path only the word, such as `switch`, and for a step the word or the commit it goes to. All of it as the assistant wrote it, so in a call that was refused it can be any text | the picked value, a note, a formula, a layout, the name of a path |
| what changed | names such as `viz:selection:bars`, each with the id of the commit that stands there now. Nothing stands there after a clear. For new rows `viz:data:sales`, with the version of the table `sales` | the values, and the rows |
| a no of Viz | one word for the reason, such as `PAYLOAD_INVALID` or `needs-column` | the sentence, which can name a path or a formula. The assistant that asked hears it |
| who | who did it, and what kind of actor said yes | your label for who said yes, where the commit came another way |
| a fault in your code | that the call broke off | the text of the fault. `onFault` hears it, unless Viz made an answer of it |

So the list points at the log, and the log holds the values. `viz:commit` is the place where the dashboard stands, and with a `namespace` it has that name in place of `viz`. Read the values on the page, with `session.commits('anywhere')`.

**The answer to the assistant is another matter.** It goes through the list as `say`, and it can hold values, as always, or words of a fault. The error of a call that broke off has the fault as its `cause`. Whoever shows these to somebody else, or saves them, has to know that.

## What this does not do

**It keeps no column from an assistant.** With `createTrail({ redact: ['pay'] })` a row reads `pay: 'REDACTED'`, and that looks safe. But the answers of Viz name a picked value in another way, `{ field: 'pay', value: 918 }`, and the assistant hears that one, in `viz.whats_here` and in `viz.rows`. Do not give a column that no assistant may read to a dashboard that one uses.

**It does not clear a trail that you open from a file** (`openTrail`). Open the session of that visit with it (`session.replay`), before you join. A page that begins anew says so itself, before anything joins. Else the picks of that visit still stand in the trail:

```js
const trail = openTrail(saved);
const list = createActions(trail);
const gone = Object.fromEntries(Object.keys(trail.state()).map((name) => [name, undefined]));
list.begin('new-visit', { by: 'system' }).done(gone);
```

## Good to know

- A rule of your page, such as "nothing behind an open pop-up", goes in between. FootTrail's word for it is `needs`. Hand over a list whose `add` puts it on each action. Make this object once and keep it, as it counts as a list of its own:

  ```js
  const behindThePopUp = { ...list, add: (name, action) => list.add(name, { ...action, needs: noPopUp }) };
  joinActionList(session, behindThePopUp);
  ```

- **The session is the judge of a call,** and not the list. So an action that names what it changes says `anyTime`: an assistant can pick a day on one chart whatever has happened since it looked.
- **What clears every chart at once, or goes back, waits for a look.** `viz.clear_all`, `viz.step`, `viz.fork` and `viz.paths` do not say `anyTime`. A `fork` through `viz.dispatch` is refused here, and the answer names `viz.fork`. When a person has picked something since the assistant looked, it hears `gone on`, and nothing is done. In a `turn` a new look comes with that. After a single `ask` it looks by itself.
- Each action says that it uses `viz:commit`, the place where the dashboard stands, and that it can change it. So another action of your page that uses this name can wait for it.
- Join a session once. For two dashboards in one list, give each a `namespace`. The list hears both. Then `holding` goes around the assistant once for each: `second.holding(first.holding(agent, run), run)`.
- `leave()` takes everything out again. The session stays as it is. Call it before the next dashboard joins in this place. A call that is still at work then goes on, and its line says that what it changed is `not known`. To join the same session again, wait until no call is at work: what such a call lands could be told by both.

## Files

| File | What is in it |
| --- | --- |
| [index.ts](index.ts) | the door |
| [joinActionList.ts](joinActionList.ts) | puts the parts together, and takes them out again |
| [entries.ts](entries.ts) | what stands in the list for each tool |
| [types.ts](types.ts) | what Viz uses of FootTrail's list |
| [tools.ts](tools.ts), [names.ts](names.ts), [actors.ts](actors.ts) | which tools are actions, what of a call may be written down, and who acted |
| [ask.ts](ask.ts), [callName.ts](callName.ts), [calls.ts](calls.ts), [told.ts](told.ts), [refusals.ts](refusals.ts), [brokeOff.ts](brokeOff.ts) | one call of an assistant, from its beginning to its end |
| [held.ts](held.ts), [holding.ts](holding.ts) | a call that waits for a yes, and an assistant whose calls all do |
| [news.ts](news.ts), [place.ts](place.ts), [data.ts](data.ts), [changes.ts](changes.ts) | what happened without the list, in its own order |
| [taken.ts](taken.ts), [quietly.ts](quietly.ts) | two joins that would mix, and a list that breaks |
