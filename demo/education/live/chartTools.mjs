import { defineTool } from 'agentfootprint';

// The server can describe and propose, but cannot edit the viewer's layout.
// Return no closures, model-authored content, selectors or unvalidated inputs.
export function chartTools(port, signal, calls) {
  let proposal;
  return {
    get proposal() { return proposal; },
    instructions: port ? [
      'When a comparison needs a breakdown that is absent from the main chart and matches an available recipe, offer it via add_chart. Avoid a redundant chart.',
      'Only propose remove_chart if asked to remove an existing panel. Nothing changes without viewer approval. A proposal is not yet on screen.',
    ].join(' ') : '',
    tools: (port?.tools ?? []).map(({ name, inputSchema, description }) => defineTool({
      name, description, inputSchema,
      async execute(args) {
        signal.throwIfAborted();
        if (proposal) throw Error('One chart proposal per turn');
        const held = port.prepare(name, args);
        if (held.status !== 'ready') return held;
        calls.push(name);
        proposal = held.result;
        return { ...proposal, applied: false,
          next: 'Ask the viewer to approve this proposal. The dashboard has not changed. Do not describe the change as complete.' };
      },
    })),
  };
}
