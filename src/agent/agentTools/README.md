# The tools of a dashboard, ready for a model

`vizAgentTools(session, options)` gives the tools of `vizAsTools`, with the same names and the same answers, in the shape that [FootTrail](https://www.npmjs.com/package/foottrailjs) serves:

- `system`: how to work with these tools, in a few lines. Give it to the model before the first question.
- `tools`: the menu. `annotations.readOnlyHint` says which ones only look.
- `turn(calls, until?)`: the calls of one turn, done one after the other, and an answer for each.
- `isError(answer)`: whether a call went wrong as a call. A refusal of the dashboard is an answer like any other.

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

It needs `npm install @modelcontextprotocol/sdk`. Make one server for each client. `putInPage` of `foottrailjs/page` takes the same tools, for an assistant that the browser brings.

## In a loop of your own

```js
const { system, tools, turn } = vizAgentTools(session, {
  names: 'api-safe', // some providers take no dot in the name of a tool
  context: ({ id }) => ({ toolCallId: id, runId }),
  onFault: console.error,
});
const answers = await turn(calls); // [{ name, input, id }, …], as the model sent them
```

## What holds for each call

- **There is an answer for every call, and `turn` never rejects.** Each answer is what JSON writes of it, so an assistant in the page and one behind a server read the same.
- **A call that breaks off says only that it did** (`BROKE_OFF`). A fault can say anything, a password too, so only your app hears it, through `onFault`. When a step had landed by then, the answer names it in `landed`: told only that a call broke, an assistant does the act a second time.
- **When `until` has ended, no further call begins** (`NOT_DONE`). One that is at work goes on to its end.
- **Only your app says which run a call belongs to**, through `context`. A model cannot, and the number of a request over MCP is no name of a run. Without `context` the steps are kept all the same, linked to no run.
- **`outputSchemas: ['compare']`** puts the shape of its answer on that tool, and an answer that has another shape breaks off.

Nobody asks a person here. A page where a person says yes first holds the call with [`prepare`](../README.md#prepare-then-land), or shares [one list of actions](../../actionList/README.md).

## Over HTTP

You choose the transport, so its limits are yours to set. A server over stdio needs none of this.

- **Limit the size of a request**, to what your largest call needs: `maxRequestBodySize` of the transport, or the limit of the body parser that reads before it. The older `SSEServerTransport` has no such option, so there it is the body parser. The default lets 4 MB in, and one such request can use up the memory of the server ([the notice](https://github.com/advisories/GHSA-46jr-4wx8-v453)). The other setting that it names, `maxToolInputElements`, is one of `McpServer`. `mcpServer` of FootTrail answers with a plain `Server`, which does not have it.
- **Check for which server a token was made**, if you use `requireBearerAuth` of the package. Without that check a token for another service can be good here, too. It takes both: `expectedResource`, and a `verifyAccessToken()` that gives back for whom the token was made, as `resource`. With the first alone every request gets 401 ([the notice](https://github.com/advisories/GHSA-rvq5-wwqv-78pq)).

## The files

| File | Owns |
|---|---|
| `vizAgentTools.ts` | Puts the parts together. |
| `answer.ts` | One call, one answer, whatever breaks. |
| `oneByOne.ts` | The order of a turn, and its end. [The story tool](../../conversation/story/README.md) uses it too. |
| `wentWrong.ts` | The words for a call that broke off, and `isError`. |
| `words.ts` | `system`, made from the names on the menu. |
| `types.ts` | The shapes. That of a tool and of a call is FootTrail's own. |
