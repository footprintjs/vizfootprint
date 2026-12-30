import { read, record, check } from '../input.js';
import { createStory } from './create.js';
import { reference } from './admit.js';
import type { StoryInput } from './types.js';

export type StoryReader = (ref: string) => StoryInput | undefined | Promise<StoryInput | undefined>;

export type StoryQuestion = (question: string) => ReturnType<StoryReader>;

/** One tool definition for native agents and MCP. Bind a permission-checked reader per session. */
export function createStoryTool(resolve: StoryReader, ask?: StoryQuestion) {
  return {
    name: 'create_story',
    description: 'Build a linked article from an authorized annual result. ' +
      (ask ? 'Supply a question or an exact result reference.' : 'Supply its exact result reference.') +
      ' Missing observations remain unknown.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        ref: { type: 'string', minLength: 1, maxLength: 160 },
        ...(ask ? { question: { type: 'string', minLength: 1, maxLength: 280 } } : {}),
      },
      ...(ask ? { minProperties: 1, maxProperties: 1 } : { required: ['ref'] }),
      additionalProperties: false,
    },
    async execute(args: unknown) {
      try {
        record(args);
        check(Reflect.ownKeys(args).length === 1, 'Use one input.');
        if (ask && Object.hasOwn(args, 'question')) {
          const question = read(args, 'question');
          check(typeof question === 'string' && question.length <= 280 && question.trim(), 'Invalid question.');
          const answer = await ask(question);
          if (answer !== undefined) return { status: 'ready' as const, story: createStory(answer) };
          return { status: 'unknown' as const };
        }
        const ref = reference(read(args, 'ref'));
        const input = await resolve(ref);
        if (input !== undefined) {
          const story = createStory(input);
          if (story.ref === ref) return { status: 'ready' as const, story };
        }
      } catch {
        // Errors from an authority may contain private details.
      }
      return { status: 'unknown' as const };
    },
  };
}
