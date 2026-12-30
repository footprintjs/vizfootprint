/** What this folder takes and hands out. The shape of a tool and of a call is FootTrail's own, so there is one of each. */
import type { Tool, ToolCall } from 'foottrailjs/tools';
import type { VizToolCallContext, VizToolResult, VizToolsOptions } from '../port.js';

export type { Tool, ToolCall } from 'foottrailjs/tools';

export interface VizAgentToolsOptions extends Omit<VizToolsOptions, 'pathEventPaging'> {
  /**
   * Which run of the assistant a call belongs to. Only your app can say it, and no model can. The `id` of a call is the name
   * that whoever served it gave it: over MCP that is the number of a request, and not the name of a run. Without this the
   * steps are kept all the same, linked to no run.
   */
  readonly context?: (call: ToolCall) => VizToolCallContext | undefined | Promise<VizToolCallContext | undefined>;
  /** For these tools the list says what shape an answer has, and each answer is checked against it. */
  readonly outputSchemas?: readonly 'compare'[];
  /** For your app: a call broke off, with this fault. The assistant hears only that it did, as a fault can say anything. It is called and not waited for, so a promise that fails in it is yours to catch. */
  readonly onFault?: (fault: unknown) => void;
}

/** One tool. Whoever serves it hands `outputSchema` on to the assistant when there is one. */
export type VizAgentTool = Tool & { readonly outputSchema?: Record<string, unknown> };

/** A dashboard for an assistant: how to work, the tools, and an answer for each call. */
export interface VizAgentTools {
  /** How to work with these tools. A page that has more to say puts its own words beside it, or in its place. */
  readonly system: string;
  readonly tools: readonly VizAgentTool[];
  /** The calls of one turn, done one after the other, and an answer for each: something that JSON can write. It never rejects. When `until` has ended, nobody waits any more, and no further call begins. */
  turn(calls: readonly ToolCall[], until?: AbortSignal): Promise<readonly VizToolResult[]>;
  /** Whether a call went wrong as a call: there is no such tool, or it broke off. A refusal of the dashboard is an answer like any other. */
  isError(answer: unknown): boolean;
}
