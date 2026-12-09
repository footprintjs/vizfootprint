/**
 * A COMMIT AS THE AGENT READS IT: who KIND approved, never the host's label.
 *
 * | the commit                          | what is served                                   |
 * |-------------------------------------|--------------------------------------------------|
 * | no approval                         | the same object                                  |
 * | an approval with no label           | the same object                                  |
 * | an approval with the host's label   | a copy: `approval` is `{ by }`, every other key and their order kept |
 */
import { describe, expect, it } from 'vitest';
import type { Approval } from '../../log/index.js';
import { servedCommit } from './servedCommit.js';

describe('a commit as the agent reads it', () => {
  it('a commit nobody approved, or approved under no label, is handed on as it is', () => {
    const plain: { readonly id: string; readonly parent: null; readonly approval?: Approval } = Object.freeze({ id: 's1', parent: null });
    const kind = Object.freeze({ id: 's1', parent: null, approval: Object.freeze({ by: 'user' as const }) });
    expect(servedCommit(plain)).toBe(plain);
    expect(servedCommit(kind)).toBe(kind);
  });

  it('the label is left out, and nothing else changes', () => {
    const commit = Object.freeze({ id: 's1', parent: null, approval: Object.freeze({ by: 'system' as const, approver: 'policy-3' }), viewId: 'bar' });
    const served = servedCommit(commit);
    expect(served).toEqual({ id: 's1', parent: null, approval: { by: 'system' }, viewId: 'bar' });
    expect(Object.keys(served)).toEqual(Object.keys(commit));
    expect(JSON.stringify(served)).not.toContain('policy-3');
    // the session's own record is not touched
    expect(commit.approval).toEqual({ by: 'system', approver: 'policy-3' });
  });
});
