import { oneByOne } from '../../agent/agentTools/oneByOne.js';
import type { ServedTools, ToolCall } from '../../agent/agentTools/types.js';
import { createStoryTool, type StoryQuestion, type StoryReader } from './tool.js';

type StoryAnswer = Awaited<ReturnType<ReturnType<typeof createStoryTool>['execute']>>;

/** The story tool for an assistant: how to work with it, the tool, and an answer for each call. */
export interface StoryAgentTools extends ServedTools {
  /** The calls of one turn, done one after the other, and an answer for each. It never rejects. When `until` has ended, no further call begins. */
  turn(calls: readonly ToolCall[], until?: AbortSignal): Promise<readonly StoryAnswer[]>;
  /** Whether a call brought no story. */
  isError(answer: unknown): boolean;
}

const SYSTEM = `You write about yearly results that this app has approved. Call create_story for them. Its article says what each number rests on, and it leaves what is missing unknown.

When the answer is "unknown", say that there is no such result. Never fill in a number from memory.`;

const UNKNOWN: StoryAnswer = Object.freeze({ status: 'unknown' });

/** The tool of `createStoryTool`, in the shape that `mcpServer` of `foottrailjs/mcp` serves. Make one for each person, as the reader decides what they may see. */
export function storyAgentTools(resolve: StoryReader, ask?: StoryQuestion): StoryAgentTools {
  const { name, description, inputSchema, execute } = createStoryTool(resolve, ask);
  const answer = async (call: ToolCall): Promise<StoryAnswer> => {
    try {
      return call.name === name ? await execute(call.input) : UNKNOWN;
    } catch {
      return UNKNOWN; // a loop of the app can hand on anything, also what is no call
    }
  };
  return Object.freeze({
    system: SYSTEM,
    tools: [{ name, description, inputSchema: structuredClone(inputSchema), annotations: { readOnlyHint: true } }],
    turn: (calls: readonly ToolCall[], until?: AbortSignal) => oneByOne(calls, answer, UNKNOWN, until),
    isError: (answer: unknown) => (answer as Partial<StoryAnswer> | undefined)?.status !== 'ready',
  });
}
