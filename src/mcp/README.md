# MCP adapter

The mcpServer entry connects authorized visualization tools to a host server. Keep protocol bindings here so a chart or session can run independently.

A call that throws answers `isError`. When its step had landed by then, the answer names the step (`… failed after s1 landed: …`), from what the session filed about that very error. A call that landed nothing never names one.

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
