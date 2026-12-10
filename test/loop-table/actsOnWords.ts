/**
 * ROWS ABOUT WHAT A CHART SHOWS AND SAYS: its bindings, what drives what, its words, the
 * analyses and the new data a person adds.
 */
import { fireEvent } from '@testing-library/react';
import { need, onChart, CHART_SPEC, dispatch, draft, pickSouth, proposalOf, words } from './hand.js';
import type { Performance } from './measure.js';
import { personCause } from './world.js';

/** A rebind of y to `units` on `sizes`, as the commit log writes it: the chart's id in its line, not its label, which was on the screen already. */
const REENCODE_WORDS = { '"y":"units"': 'y = units', '"sizes"': 'reencode sizes' };
/** Words for `sizes`, as the commit log names the chart they were written (or proposed) for. */
const DESCRIBE_WORDS = { '"sizes"': 'describe sizes' };
const PROPOSE_WORDS = { '"sizes"': 'propose sizes' };

export const WORD_ACTS: Readonly<Record<string, Performance>> = {
  // ── what a chart shows, what drives what, and the words ──
  'reencode': {
    person: async (w) => void (await w.store.reencode('sizes', 'y', 'units')),
    givesReason: true,
    tells: ['"sizes"', '"y":"units"'],
    drawn: REENCODE_WORDS,
    shows: { 'chart sizes': [], 'commit log': ['"sizes"', '"y":"units"'] },
    agent: (w, why) => dispatch(w, { verb: 'reencode', viewId: 'sizes', channel: 'y', field: 'units', intent: why }),
  },
  'reencode-after-many': {
    setup: async (w) => {
      await pickSouth(w);
      await w.session.dispatch({ verb: 'select', viewId: 'regions', field: 'region', values: ['South', 'East'], cause: personCause('two regions') } as never, { as: 'user' });
    },
    person: async (w) => void (await w.store.reencode('sizes', 'y', 'units')),
    givesReason: true,
    tells: ['"sizes"', '"y":"units"'],
    drawn: REENCODE_WORDS,
    shows: { 'chart sizes': [], 'commit log': ['"sizes"', '"y":"units"'] },
    agent: (w, why) => dispatch(w, { verb: 'reencode', viewId: 'sizes', channel: 'y', field: 'units', intent: why }),
  },
  'reencode-several': {
    person: async (w) => void (await w.store.reencodeSet('sizes', { x: 'price', y: 'units' })),
    givesReason: true,
    tells: ['"sizes"', '"x":"price"', '"y":"units"'],
    drawn: { '"x":"price"': 'x → price', '"y":"units"': 'y → units', '"sizes"': 'reencode sizes' },
    shows: { 'chart sizes': [], 'commit log': ['"sizes"', '"x":"price"', '"y":"units"'] },
    agent: (w, why) => dispatch(w, { verb: 'reencode', viewId: 'sizes', bindings: { x: 'price', y: 'units' }, intent: why }),
  },
  'link-edit': {
    person: async (w) => void (await w.store.link({ source: 'regions', kind: 'point', target: 'products', response: 'highlight' })),
    givesReason: true,
    tells: ['"regions"', '"products"', '"highlight"'],
    // the matrix's labels were on the screen already: the commit log's line names the two charts
    drawn: { '"regions"': 'regions point →', '"products"': '→ products' },
    shows: { 'link matrix': ['"highlight"'], 'commit log': ['"regions"', '"products"'] },
    agent: (w, why) => dispatch(w, { verb: 'link', source: 'regions', kind: 'point', target: 'products', response: 'highlight', intent: why }),
  },
  'describe': {
    person: async (w) => void (await w.store.describe('sizes', 'caption', words('human', 'Orders by size and price.'))),
    givesReason: true,
    tells: ['"sizes"', 'Orders by size and price.'],
    drawn: DESCRIBE_WORDS,
    shows: { 'editor of sizes': ['Orders by size and price.'], 'commit log': ['"sizes"'] },
    agent: (w, why) => dispatch(w, { verb: 'describe', viewId: 'sizes', slot: 'caption', record: words('agent', 'Orders by size and price.'), intent: why }),
  },
  'propose-words': {
    person: async (w) => void (await w.store.propose('sizes', 'caption', words('human', 'Orders by size and price.'))),
    givesReason: true,
    tells: ['"sizes"', 'Orders by size and price.'],
    drawn: PROPOSE_WORDS,
    shows: { 'editor of sizes': ['Orders by size and price.'], 'commit log': ['"sizes"'] },
    agent: (w, why) => dispatch(w, { verb: 'describe', viewId: 'sizes', slot: 'caption', record: words('agent', 'Orders by size and price.'), proposal: true, intent: why }),
  },
  'accept-proposal': {
    setup: draft,
    person: async (w) => void (await w.store.acceptProposal('sizes', 'caption', proposalOf(w))),
    givesReason: true,
    tells: ['"sizes"', 'accepted'],
    agent: async (w, why) => dispatch(w, { verb: 'describe', viewId: 'sizes', slot: 'caption', record: null, accept: proposalOf(w), intent: why }),
  },
  'decline-proposal': {
    setup: draft,
    person: async (w) => void (await w.store.declineProposal('sizes', 'caption', proposalOf(w), 'not shown by this chart')),
    givesReason: true,
    tells: ['"sizes"', 'declined'],
    agent: async (w, why) => dispatch(w, { verb: 'describe', viewId: 'sizes', slot: 'caption', record: null, decline: { proposal: proposalOf(w), reason: 'not shown by this chart' }, intent: why }),
  },
  'note': {
    person: async (w) => void (await w.store.describe('note:n1', 'caption', { text: 'Coffee sells in bigger orders.', author: { kind: 'human', by: 'the analyst' } })),
    givesReason: true,
    tells: ['n1', 'Coffee sells in bigger orders.'],
    shows: { 'note n1': ['n1', 'Coffee sells in bigger orders.'] },
    agent: (w, why) => dispatch(w, { verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: 'Coffee sells in bigger orders.', author: { kind: 'agent' }, basis: { columns: ['units'] } }, intent: why }),
  },
  'remove-chart-finding': {
    setup: async (w) => {
      const add = await w.agent.call('viz.annotate', { viewId: 'regions', finding: { kind: 'marks', field: 'region', value: 'South', label: 'Southern orders' } });
      if (!add.ok) throw new Error('Could not seed the chart finding');
      await w.store.refresh();
    },
    person: async (w, screen) => {
      await onChart(screen, 'regions', el => fireEvent.click(need(el.querySelector('button[aria-label="Remove finding: Southern orders"]'), 'remove finding')));
      await w.store.refresh();
    },
    givesReason: true,
    tells: ['remove'],
    shows: { 'chart regions': [], 'commit log': ['remove'] },
    agent: (w, intent) => w.agent.call('viz.annotate', { viewId: 'regions', intent, finding: { kind: 'remove', id: w.session.log.records.at(-1)!.id } }),
  },
  'annotate': {
    person: async (w) => void (await w.session.dispatch({ verb: 'annotate', target: 'sizes', note: 'look at the top right', cause: personCause('a pointer for later') }, { as: 'user' })),
    givesReason: true,
    tells: ['look at the top right'],
    // no part of this screen draws an annotation on its chart: the commit log is where it is said
    shows: { 'commit log': ['look at the top right'] },
    agent: (w, why) => dispatch(w, { verb: 'annotate', target: 'sizes', note: 'look at the top right', intent: why }),
  },

  // ── analyses and new data ──
  'analyze': {
    person: async (w) => void (await w.store.analyze('revenue')),
    givesReason: true,
    tells: ['"revenue"'],
    shows: { 'editor of sizes': ['"revenue"'] },
    agent: (w, why) => w.agent.call('viz.declare_analysis', { analysisId: 'revenue', intent: why }),
  },
  'add-column': {
    person: async (w) => void (await w.store.addColumn('doubled', 'units * 2')),
    givesReason: true,
    tells: ['"doubled"'],
    agent: (w, why) => dispatch(w, { verb: 'analyze', analysisId: 'doubled', def: { builtin: 'formula', expression: 'units * 2', name: 'doubled' }, intent: why }),
  },
  'add-aggregate': {
    person: async (w) => void (await w.store.addAggregate('by_region', { groupBy: ['region'], measures: [{ as: 'total', op: 'sum', of: 'units' }] })),
    givesReason: true,
    tells: ['"by_region"'],
    agent: (w, why) => dispatch(w, { verb: 'analyze', analysisId: 'by_region', def: { builtin: 'aggregate', name: 'by_region', groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'units' }] } }] }, intent: why }),
  },
  'propose-chart': {
    person: async (w) => void (await w.session.proposeChart({ id: 'c1', spec: CHART_SPEC, claim: 'bigger orders cost more' } as never, { as: 'user' })),
    givesReason: false,
    tells: ['c1'],
    shows: { 'ledger': ['c1'] },
    agent: (w) => w.agent.call('viz.propose_chart', { id: 'c1', spec: CHART_SPEC, rationale: 'bigger orders cost more' }),
  },
};
