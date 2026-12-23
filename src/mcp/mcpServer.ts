/**
 * mcpServer(session) — expose an {@link InteractionSession} as a real MODEL
 * CONTEXT PROTOCOL server, so any MCP host (Claude Desktop, a LangGraph MCP
 * client, Cursor, …) can drive the dashboard with no framework-specific glue.
 *
 * It wraps {@link vizAsTools} (Mode B): `tools/list` returns the FIXED tool
 * array (whats_here / dispatch / declare_analysis / why / fork / bookmark /
 * paths / compare / propose_chart) and `tools/call` routes to the port. Because
 * the tool set never changes, a plain MCP server works with no
 * `tools/list_changed` churn — the whole point of the fixed-tool design.
 *
 * This module lives behind the `vizfootprint/mcp` subpath and is the ONLY place
 * `@modelcontextprotocol/sdk` (an OPTIONAL peer dependency) is imported — the
 * core `vizfootprint/agent` entry stays SDK-free, mirroring hcifootprint
 * (`hcifootprint/src/serve/mcp-server.ts`). You pick the transport (stdio, SSE,
 * streamable HTTP) and connect it yourself.
 *
 * @example
 *   import { mcpServer } from 'vizfootprint/mcp';
 *   import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
 *   const server = mcpServer(session);
 *   await server.connect(new StdioServerTransport());
 */
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { vizAsTools, vizToolNames, type VizToolCallContext, type VizToolsOptions } from '../agent/vizAsTools.js';
import { checkVizResult, VIZ_TOOL_OUTPUT_SCHEMAS } from '../agent/compareResult.js';
import { landedBefore } from '../session/landedThrow.js';
import type { InteractionSession } from '../session/index.js';

export interface McpServerOptions extends VizToolsOptions {
  /**
   * Trusted host bridge: resolve native agent execution context for this
   * transport request. MCP request/session ids alone are NOT agent identities.
   * Absent => records honestly remain unlinked to an agent runtime.
   */
  executionContext?: (request: { readonly name: string; readonly requestId: string | number; readonly sessionId?: string }) => VizToolCallContext | undefined | Promise<VizToolCallContext | undefined>;
  /** Advertise and check the structured result for selected tools. Off by default. */
  outputSchemas?: readonly 'compare'[];
  /** Server name advertised over MCP. Default 'vizfootprint'. */
  name?: string;
  /** Server version advertised over MCP. Default '0.1.0'. */
  version?: string;
}

/**
 * Build an MCP `Server` backed by a live session. Attach any transport with
 * `server.connect(transport)`. The tool surface is IDENTICAL to
 * `vizAsTools(session)` (family dual-surface parity), and so is its actor: an
 * agent's, unless the host states another with `as` — never the session's
 * default actor.
 */
export function mcpServer(session: InteractionSession, opts?: McpServerOptions): Server {
  if (opts?.pathEventPaging) throw new Error('path-event paging requires a host-authorized delivery port');
  const port = vizAsTools(session, opts);
  const namespace = opts?.namespace ?? 'viz';
  const structuredCompare = opts?.outputSchemas?.includes('compare') === true
    ? vizToolNames({ namespace, style: opts.names }).encode(namespace + '.compare')
    : undefined;
  const server = new Server(
    { name: opts?.name ?? 'vizfootprint', version: opts?.version ?? '0.1.0' },
    { capabilities: { tools: {} } },
  );

  const history = port.selectionHistory;
  if (history) server.onclose = history.dispose;

  // Fixed tool list — identical bytes every request (Mode B), so no list_changed.
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: port.tools().map((tool) => tool.name === structuredCompare
      ? { ...tool, outputSchema: structuredClone(VIZ_TOOL_OUTPUT_SCHEMAS.compare) }
      : tool) as Tool[],
  }));

  // Route a call to the port. A domain rejection (a typed gap, a not-implemented
  // why) is a NORMAL result the model reads; only a genuinely unknown tool or an
  // unexpected throw is surfaced as isError.
  server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
    const { name, arguments: args } = request.params;
    const filedBefore = session.gapLedger.size;
    try {
      const context = await opts?.executionContext?.({ name, requestId: extra.requestId, ...(extra.sessionId !== undefined ? { sessionId: extra.sessionId } : {}) });
      if (history && name === history.name) {
        return { content: [{ type: 'text' as const, text: history.read(args, context) }] };
      }
      const result = await port.call(name, args ?? {}, context);
      if (name === structuredCompare) {
        const checked = checkVizResult('compare', result);
        if (!checked.ok) return compareUnavailable();
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(checked.value) }],
          structuredContent: checked.value,
        };
      }
      const misused = result['reason'] === 'UNKNOWN_TOOL';
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        ...(misused ? { isError: true } : {}),
      };
    } catch (error) {
      if (name === structuredCompare) return compareUnavailable();
      return {
        content: [{ type: 'text' as const, text: history?.name === name
          ? 'Selection history is unavailable.'
          : failureWords(name, error, landedBefore(session.gapLedger.rows().slice(filedBefore), error)) }],
        isError: true,
      };
    }
  });

  return server;
}

/** A call that threw after a step landed is not one that did nothing: told only "failed", an agent does the act again. */
function failureWords(tool: string, error: unknown, landed: readonly string[]): string {
  if (landed.length === 0) return `vizfootprint: tool '${tool}' failed: ${String(error)}`;
  return `vizfootprint: tool '${tool}' failed after ${landed.join(', ')} landed: ${String(error)}. What landed stays on the record, and calling this tool again can do it a second time: look before you repeat it.`;
}

function compareUnavailable() {
  return {
    content: [{ type: 'text' as const, text: 'Viz compare result is unavailable.' }],
    isError: true as const,
  };
}
