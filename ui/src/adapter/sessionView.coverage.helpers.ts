import { vi } from 'vitest';
import type { RawPollState } from './sessionView.js';

export const RAW: RawPollState = {
  defaultTable: 'data',
  records: [
    { id: '1', parent: null, viewId: 'scatter', kind: 'interval', field: 'price', value: [10, 90], cause: { requestedBy: 'user', intent: 'brush price' } },
    { id: '2', parent: '1', viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'agent', intent: 'select formal' } },
    { id: '3', parent: '1', viewId: 'scatter', kind: 'interval', field: 'price', value: [40, 60], cause: { requestedBy: 'user', intent: 'narrower' } },
  ],
  views: [
    {
      viewId: 'scatter',
      actor: 'user',
      label: 'Price',
      selectionKinds: ['interval'],
      canProbe: true,
      mounted: true,
      encodings: { x: 'price', y: 'rating' },
      columns: [{ field: 'price', type: 'number', role: 'measure' }, { field: 'rating', type: 'number' }],
    },
  ],
  activeSelections: [{ viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' }],
  analyses: [{ id: 'correlation', kind: 'test', produces: 'evidence', ready: true }],
  fdr: { procedure: 'LORD++', alpha: 0.05, tests: 2, discoveries: 1, wealth: 0.031, ledger: [{ step: 1, hypothesisId: 'h1', pValue: 0.004, alphaThreshold: 0.02, reject: true, wealthAfter: 0.03 }] },
  columns: { data: [{ field: 'price', type: 'number', role: 'measure' }, { field: 'category', type: 'string' }] },
  gaps: [{ code: 'needs-column', op: 'analyze', detail: 'cluster_id not present', target: 'cluster_id' }],
  branches: [{ tip: '2', length: 2, actor: 'agent', active: false }, { tip: '3', length: 2, actor: 'user', active: true }],
  bookmarks: [{ label: 'before-cluster', commitId: '1', ts: 100, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }],
  cursor: '1',
  head: '3',
  cursorTests: 0,
  viewingPast: true,
  mode: 'scripted',
};

// ── a small stateful fake `/api/*` server: GET /api/state reflects whatever
// cursor the last POST /api/seek set, so seek-driven tests observe REAL state
// changes rather than just "was fetch called" ────────────────────────────────
export function fakeServer(initial: RawPollState) {
  let cursor = initial.cursor ?? null;
  const calls: { url: string; body?: unknown }[] = [];
  const impl = vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
    calls.push({ url, body });
    if (init?.method === 'POST') {
      if (url === '/api/seek' && typeof body?.['commitId'] === 'string') cursor = body['commitId'] as string;
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    }
    return { ok: true, json: async () => ({ ...initial, cursor }) } as unknown as Response;
  });
  return { impl: impl as unknown as typeof fetch, calls };
}

// a minimal one-commit fixture for tests that only need "a working poll source"
const SIMPLE_RAW: RawPollState = {
  records: [{ id: '1', parent: null, viewId: 'scatter', kind: 'point', field: 'category', value: 'A', cause: { requestedBy: 'user' } }],
  views: [{ viewId: 'scatter', actor: 'user', encodings: { x: 'price' } }],
  cursor: '1',
  head: '1',
};

export function fakeFetch() {
  return fakeServer(SIMPLE_RAW);
}
