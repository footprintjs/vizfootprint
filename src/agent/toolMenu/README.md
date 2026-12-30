# Tool menu

What a host lists for the model before any call: each tool's description and
input schema, and the catalogue that names them. Nothing here reads a session.

| File | Owns |
|---|---|
| `descriptions.ts` | The authored description of each base tool, one constant per tool. |
| `schemas.ts` | The input schema of each base tool except `dispatch`, and `OPTIONAL_INTENT`, the `intent` property several schemas share. |
| `dispatchSchema.ts` | The input schema of `dispatch`. |
| `withoutFork.ts` | `dispatch` without its fork, for [the list of actions](../../actionList/README.md), which takes a fork by its own name only. |
| `onlyLooks.ts` | Which tools only look. [The tools for a model](../agentTools/README.md) say it of each one. |
| `catalog.ts` | The base descriptors and optional tools, `catalog`, and the two public doors `vizToolDescriptors` and `vizToolNames`. |

## How the words of `dispatch` are laid out

A model reads the description and the schema of `dispatch` together, before every
call, so each rule is said once:

- `DISPATCH_DESCRIPTION` has one line for each verb: what it does, and in brackets
  every parameter that it reads. `../toolCall/verbArguments.test.ts` holds the
  brackets against what the code really reads.
- `dispatchSchema` says at each parameter what it may hold. A new rule goes there.
  `intent`, which every verb takes, stands there only.

`dispatchWords.test.ts` holds the two together under a fixed number of letters.

`../vizAsTools.ts` re-exports `vizToolDescriptors`, `vizToolNames` and
`VizDescriptorOptions`. The other names are for this folder, the facade and the list of actions.

```ts
import { catalog } from './toolMenu/catalog.js';
const { names, served } = catalog({ namespace: 'viz' });
```

Passing `chartKinds: true` adds the read-only chart catalog to the selected menu and its reversible name map. Its descriptor and answer live in [chartKinds](../chartKinds/README.md).

Passing `gestures` (a list of names) adds those [gesture tools](../gestures/README.md) after it, in their fixed order. With neither option the menu keeps its bytes.

Passing `meanings: true` appends one sentence to the `whats_here` and `dispatch` descriptions, the menu a port given `meanings` serves. The sentences live in [declaredActs](../declaredActs/README.md); every other descriptor keeps its bytes, the gesture tools' included: they come after, untouched.

Passing `directedWalks: true` puts the walks `upstream` and `downstream` in the words of the parameter `walk` of `dispatch`, with which way each goes and what it needs. `vizAsTools` passes it when the dashboard's relations declare which end of an edge is the source ([law 8](../../def/README.md#relations--the-edges-between-tables)). Without it the menu keeps its bytes.

Passing `levels: true` appends one sentence to the `dispatch` description, before the meanings' sentence when both are asked for: how to open a box, and how to go up. `vizAsTools` passes it when a table declares [`levels`](../../def/README.md#levels-what-a-row-is-inside-of). Without it the menu keeps its bytes.

Passing `attention: true` appends one group of sentences to the `whats_here` description, after the meanings' sentence when both are asked for: the menu a port given an `attention` reader serves. The sentences live in [attention](../attention/README.md); every other descriptor keeps its bytes.

Passing `notes: true` adds the `note` tool after the chart catalog and before the gesture tools. Its descriptor lives in [note](../note/README.md). Without it the menu keeps its bytes.
