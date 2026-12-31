import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools, vizToolDescriptors, vizToolNames } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { allCalculations } from '../calculations/index.js';

const create = () => buildDashboard(makeDashboardDef(), { analyses: allCalculations }).createSession();

describe('static tool discovery', () => {
  it('returns the original nine descriptors without a dashboard or shared mutable schemas', () => {
    const menu = vizToolDescriptors();
    expect(menu).toHaveLength(9);
    expect(createHash('sha256').update(JSON.stringify(menu)).digest('hex')).toBe('1a24015de8fc6f91fee0ea15fd0be9b59d6f626bfbf8fa0c1b106e825a7d63d0');
    expect(vizAsTools(create()).tools()).toEqual(menu);
    menu[0]!.inputSchema['properties'] = {};
    expect(vizToolDescriptors()).not.toEqual(menu);
  });

  it('uses one mapping for independent discovery, optional tools, and an actual read', async () => {
    for (const namespace of ['viz', 'a:b', 'a/b', 'a b', 'a.b', 'a_b', 'a-b', '', '🧭']) {
      const options = { namespace, names: 'api-safe' as const, selectionHistory: true };
      const map = vizToolNames({ namespace, style: 'api-safe', selectionHistory: true });
      const menu = vizToolDescriptors(options);
      const s = create();
      const port = vizAsTools(s, { ...options, selectionHistory: () => undefined });
      expect(port.tools()).toEqual(menu);
      for (const tool of menu) {
        expect(tool.name).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
        const original = map.decode(tool.name)!;
        expect(original.startsWith(namespace + '.')).toBe(true);
        expect(map.encode(original)).toBe(tool.name);
      }
      const full = await vizAsTools(s).call('viz.whats_here');
      expect(await port.call(map.encode(namespace + '.whats_here'))).toEqual(full);
      expect(port.selectionHistory.name).toBe(map.encode(namespace + '.selection_changes'));
      expect(await port.call(namespace + '.whats_here')).toMatchObject({ ok:false, reason:'UNKNOWN_TOOL' });
    }
  });

  it('keeps distinct namespace spellings distinct and refuses unknown or overlong names', () => {
    const namespaces = ['a:b', 'a/b', 'a b', 'a_b', 'a.b', 'a-b', 'a_u003ab', 'x🧭', 'x\ud83e', 'x\ufffd'];
    const wires = namespaces.map(namespace => vizToolNames({ namespace, style:'api-safe' }).encode(namespace + '.why'));
    expect(new Set(wires).size).toBe(namespaces.length);
    const names = vizToolNames({style:'api-safe'});
    expect(names.encode('viz.whats_here')).toBe('whats_here');
    expect(names.decode('unregistered')).toBeUndefined();
    expect(names.decode('selection_changes')).toBeUndefined();
    expect(() => names.encode('viz.unregistered')).toThrow();
    const suffix = 'declare_analysis';
    const fits = 'a'.repeat(64 - 'v_-'.length - suffix.length);
    expect(vizToolNames({namespace:fits,style:'api-safe'}).encode(fits + '.' + suffix)).toHaveLength(64);
    expect(() => vizToolDescriptors({namespace:fits + 'x',names:'api-safe'})).toThrow(/64/);
    expect(() => vizAsTools(create(),{namespace:'x'.repeat(1000),names:'api-safe'})).toThrow(/64/);
    expect(() => vizToolDescriptors({namespace:fits,names:'api-safe',selectionHistory:true})).toThrow(/64/);
    const legacy = vizToolNames({namespace:'a/b'});
    expect(legacy.encode('a/b.why')).toBe('a_b.why');
    expect(legacy.decode('a_b.why')).toBe('a/b.why');
  });
});
