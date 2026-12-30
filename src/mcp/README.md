# MCP adapter

The mcpServer entry connects authorized visualization tools to a host server. Keep protocol bindings here so a chart or session can run independently.

A call that throws answers `isError`. When its step had landed by then, the answer names the step (`… failed after s1 landed: …`), from what the session filed about that very error. A call that landed nothing never names one.

## Over HTTP

You choose the transport, so its limits are yours to set. A server over stdio needs none of this.

- **Limit the size of a request**, to what your largest call needs: `maxRequestBodySize` of the transport, or the limit of the body parser that reads before it. The older `SSEServerTransport` has no such option, so there it is the body parser. The default lets 4 MB in, and one such request can use up the memory of the server ([GHSA-46jr-4wx8-v453](https://github.com/advisories/GHSA-46jr-4wx8-v453)). The other setting that the notice names, `maxToolInputElements`, is one of `McpServer`. `mcpServer` and `storyMcpServer` answer with a plain `Server`, which does not have it.
- **Check for which server a token was made**, if you use `requireBearerAuth` of the package. Otherwise a token for another service can be good here, too. It takes both: `expectedResource`, and a `verifyAccessToken()` that gives back for whom the token was made, as `resource`. With the first alone every request gets 401 ([GHSA-rvq5-wwqv-78pq](https://github.com/advisories/GHSA-rvq5-wwqv-78pq)).

[index](index.ts) · [mcpServer](mcpServer.ts)

## A dedicated story server

```js
import { storyMcpServer } from 'vizfootprint/mcp';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

// Supply a result reader and, optionally, a question resolver from your application.
export async function serve(readAuthorizedResult, answerAuthorizedQuestion) {
  const server = storyMcpServer(readAuthorizedResult, answerAuthorizedQuestion);
  await server.connect(new StdioServerTransport());
}
```

Create a separate server for each permission scope. Only the host may supply evidence.
The single tool is `create_story`. Pass `{ref}` or, when enabled, `{question}` to it.
A successful call carries the [linked article](../conversation/README.md) as JSON text.
An unavailable, invalid or crossed result returns `isError` and an unknown status.
A normal dashboard session keeps its existing tools.
