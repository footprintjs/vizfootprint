# The tools of a dashboard, ready for a model

`vizAgentTools(session, options)` gives the tools of `vizAsTools`, with the same names and the same answers, in the shape that [FootTrail](https://www.npmjs.com/package/foottrailjs) serves:

- `system`: how to work with these tools, in a few lines. Give it to the model before the first question.
- `tools`: the menu. `annotations.readOnlyHint` says which ones only look.
- `turn(calls, until?)`: the calls of one turn, done one after the other, and an answer for each.
- `isError(answer)`: whether a call went wrong as a call. A refusal of the dashboard is an answer like any other. The server hands this on to the client.

## Serve them over MCP

VizFootprint has no server of its own. FootTrail has one, so a page that shares [one list of actions](../../actionList/README.md) and a page with only charts are served in the same way.

```js
import { mcpServer } from 'foottrailjs/mcp';
import { vizAgentTools } from 'vizfootprint/agent';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

export async function serve(session) {
  const server = mcpServer(vizAgentTools(session), { name: 'sales-dashboard', version: '1.0.0' });
  await server.connect(new StdioServerTransport());
}
```

It needs `npm install @modelcontextprotocol/sdk`. Make one server for each client. If you serve over HTTP, some limits are yours to set: FootTrail [says which](https://github.com/footprintjs/foottrailjs/blob/main/docs/guide.md#over-mcp). `putInPage` of `foottrailjs/page` takes the same tools, for an assistant that the browser brings. The page hands on neither `system` nor `isError` nor an `outputSchema`, so an assistant there knows only what each tool says of itself.

## In a loop of your own

```js
const { system, tools, turn } = vizAgentTools(session, {
  names: 'api-safe', // some providers take no dot in the name of a tool
  context: ({ id }) => (id === undefined ? undefined : { toolCallId: id, runId }),
  onFault: console.error,
});
const answers = await turn(calls); // [{ name, input, id }, …], as the model sent them
```

## What holds for each call

- **There is an answer for every call, and `turn` never rejects.** Each answer is what JSON writes of it, so an assistant in the page and one behind a server read the same.
- **A call that breaks off says only that it did** (`BROKE_OFF`). A fault can say anything, a password too, so only your app hears it, through `onFault`. The answer names in `landed` the steps that are known to have landed: told only that a call broke, an assistant does the act a second time. Without `landed` it says to look first.
- **Where the dashboard goes on after a fault, the answer can hold its words.** A step that `viz.paths` could not bring over says why, and so does a calculation whose column could not be written. So keep secrets out of the errors of a data source.
- **When `until` has ended, no further call begins** (`NOT_DONE`). One that is at work goes on to its end.
- **The calls of one `turn` are done one after the other.** A server and a page make a `turn` of each call, so there two calls can be at work together.
- **Only your app says which run a call belongs to**, through `context`. A model cannot, and the number of a request over MCP is no name of a run. In the page a call has no `id`. Without `context`, or where it gives nothing, the steps are kept all the same, linked to no run.
- **`outputSchemas: ['compare']`** puts the shape of its answer on that tool, and an answer that has another shape, or is too large to check, breaks off. The server then gives the answer as data, too (`structuredContent`).

Nobody asks a person here. A page where a person says yes first holds the call with [`prepare`](../README.md#prepare-then-land), or shares [one list of actions](../../actionList/README.md).

## The files

| File | Owns |
|---|---|
| `vizAgentTools.ts` | Puts the parts together. |
| `answer.ts` | One call, one answer, whatever breaks. |
| `oneByOne.ts` | The order of a turn, and its end. [The story tool](../../conversation/story/README.md) uses it too. |
| `wentWrong.ts` | The words for a call that broke off, and `isError`. |
| `words.ts` | `system`, made from the names on the menu. |
| `types.ts` | The shapes. That of a tool and of a call is FootTrail's own. |
