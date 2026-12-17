import { describe, expect, it } from 'vitest';
import { assertUnified, noExtras } from './isolated.mjs';

function fixture(entries = {}) {
  return { packages: { '': { name: 'host' }, 'node_modules/vizfootprint': { version: '10.0.0' }, ...entries } };
}

describe('installed public host', () => {
  it('accepts one library and allows explicitly requested optional peers', () => {
    expect(() => noExtras(fixture())).not.toThrow();
    expect(() => assertUnified(fixture({ 'node_modules/vega-lite': {} }))).not.toThrow();
  });

  it.each(['vizfootprint', 'vizfootprint-ui', 'vizfootprint-studio', 'vizfootprint-vega-lite'])(
    'detects nested and aliased copies of %s', name => {
      const nested = fixture({ ['node_modules/fork/node_modules/' + name]: {} });
      const alias = fixture({ 'node_modules/fork/node_modules/adapter': { name } });
      expect(() => assertUnified(nested)).toThrow();
      expect(() => assertUnified(alias)).toThrow();
    },
  );

  it('loads React only when requested', () => {
    const app = fixture({ 'node_modules/react': {}, 'node_modules/react-dom': {} });
    expect(() => noExtras(app)).toThrow(/unexpected package/);
    expect(() => noExtras(app, { react: true })).not.toThrow();
  });

  it.each(['agentfootprint', 'footprint-storydeck', '@duckdb/duckdb-wasm', 'vega', 'vega-lite'])(
    'does not allow a plain chart to pull in %s', name => {
      const nested = fixture({ ['node_modules/fork/node_modules/' + name]: {} });
      expect(() => noExtras(nested, { react: true })).toThrow(/unexpected package/);
      const alias = fixture({ 'node_modules/adapter': { name } });
      expect(() => noExtras(alias, { react: true })).toThrow(/unexpected package/);
    },
  );
});
