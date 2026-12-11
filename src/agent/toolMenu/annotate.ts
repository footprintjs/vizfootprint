import type { VizTool } from '../port.js';

export const annotationDescriptor: VizTool = {
  name: 'annotate',
  description: 'Leave a finding on the chart; it filters nothing. Outline rows by rowIds or an exact field/value, draw a line at a value or a band between two values on the named axis and field. Give it a label of at most 80 characters. To remove one, name its add commit id.',
  inputSchema: {
    type: 'object', additionalProperties: false, required: ['viewId', 'finding'],
    properties: {
      viewId: { type: 'string' }, intent: { type: 'string', description: 'Why this finding is being added or removed.' },
      finding: {
        type: 'object', additionalProperties: false, required: ['kind'],
        properties: {
          kind: { enum: ['marks', 'line', 'band', 'remove'] },
          label: { type: 'string', minLength: 1, maxLength: 80 },
          rowIds: { type: 'array', minItems: 1, items: { type: 'string' } },
          field: { type: 'string' }, value: { type: ['string', 'number', 'boolean'] },
          axis: { enum: ['x', 'y'] }, at: { type: ['number', 'string'] }, from: { type: ['number', 'string'] }, to: { type: ['number', 'string'] },
          id: { type: 'string' },
        },
      },
    },
  },
};
