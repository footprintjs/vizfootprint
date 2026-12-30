# MCP adapter

The mcpServer entry connects authorized visualization tools to a host server. Keep protocol bindings here so a chart or session can run independently.

A call that throws answers `isError`. When its step had landed by then, the answer names the step (`… failed after s1 landed: …`), from what the session filed about that very error. A call that landed nothing never names one.

## Over HTTP

You choose the transport, so its limits are yours to set. A server over stdio needs none of this.

- **Limit the size of a request**, to what your largest call needs: `maxRequestBodySize` of the transport, or the limit of the body parser that reads before it. The default lets 4 MB in, and one such request can use up the memory of the server ([GHSA-46jr-4wx8-v453](https://github.com/advisories/GHSA-46jr-4wx8-v453)). The other setting that the notice names, `maxToolInputElements`, is one of `McpServer`. `mcpServer` answers with a plain `Server`, which does not have it.
- **Check for which server a token was made**, if you use `requireBearerAuth` of the package. Without `expectedResource` a token for another service is good here, too ([GHSA-rvq5-wwqv-78pq](https://github.com/advisories/GHSA-rvq5-wwqv-78pq)).

[index](index.ts) · [mcpServer](mcpServer.ts)
