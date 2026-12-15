import { describe, expect, it } from 'vitest';
import { address, observations, valueDomain } from './model.js';
import { Bar, Dot, Layer, Rule, Stem, plan } from './parts.js';

const layer = { id: 'revenue', category: 'city', value: 'amount', unit: 'USD' };
const row = { key: 1, city: 'Oak', amount: 6 };
const plot = { id: 'v', title: 'Revenue', width: 300, height: 140, keyField: 'key', data: [row] };

describe('one row per measured observation', () => {
  it('skips missing cells without coercing, reading getters or losing zero and typed keys', () => {
    const input = [row, { key:'1', city:2, amount:0 }, { ...row, key:Infinity }, { ...row, city:'' },
      { ...row, amount:null }, { ...row, amount:'1' }, { ...row, amount:NaN },
      { ...row, amount:-1 }, { ...row, amount:7 }, Object.create(row),
      { ...row, get amount() { throw Error('unexpected read'); } }];
    expect(observations(input, 'key', layer, [0,6])).toEqual({ marks:[
      {key:1, label:'Oak', value:6}, {key:'1', label:'2', value:0}], omitted:9 });
    expect(() => observations([row,row], 'key', layer)).toThrow(/stable key/);
  });
  it('rejects ambiguous addresses', () => {
    for (const [v,l] of [['','a'],['x',' '],['x~x','a'],['x','a~a'],['v','a'.repeat(160)]] as const)
      expect(() => address(v,l)).toThrow(/valid names/);
  });
  it('widens only inferred domains and validates guides and spans', () => {
    const sets = [observations([row, { ...row, key:2, amount:-1 }], 'key', layer)];
    expect(valueDomain(sets)).toEqual([-1,6]);
    expect(valueDomain(sets, undefined, 10)).toEqual([-1,10]);
    expect(valueDomain([])).toEqual([0,1]);
    expect(valueDomain([], [1,5], 5)).toEqual([1,5]);
    for (const value of [-1,12,Infinity]) expect(() => valueDomain([], [0,10], value)).toThrow(/guide/);
    for (const domain of [[1,1],[4,0],[-1e308,1e308]] as const) expect(() => valueDomain([],domain)).toThrow(/domain/);
  });
});

it('requires one unambiguous target, one shared unit and a visible baseline', () => {
  const run = (children: React.ReactNode) => plan({ ...plot, children, domain:[2,7] });
  const first=<Layer {...layer}><Dot/></Layer>;
  expect(() => Dot({})).toThrow(/Plot/);
  expect(() => run([])).toThrow(/unique/);
  expect(() => run([first,first])).toThrow(/unique/);
  expect(() => run(<circle/>)).toThrow(/Layer children/);
  expect(() => run([first,<Rule label="a" value={4}/>,<Rule label="b" value={5}/>])).toThrow(/Rule/);
  expect(() => run([first,<Layer {...layer} id="profit" unit="%"><Dot/></Layer>])).toThrow(/same unit/);
  expect(() => run(<Layer {...layer} unit=""><Dot/></Layer>)).toThrow(/same unit/);
  expect(() => run(<Layer {...layer}><Stem/></Layer>)).toThrow(/needs/);
  expect(() => run(<Layer {...layer}><Dot/><Bar/></Layer>)).toThrow(/target/);
  expect(() => run(<Layer {...layer}><Stem from={20}/><Bar/></Layer>)).toThrow(/stem/);
  expect(() => run(<Layer {...layer}><Bar/></Layer>)).toThrow(/baseline/);
  expect(() => run(<Layer {...layer}><Stem from={10}/><Dot/></Layer>)).toThrow(/baseline/);
  expect(() => run(<Layer {...layer}><Stem/><Stem/><Dot/></Layer>)).toThrow(/target/);
  expect(run(<Layer {...layer}>{null}<Stem from={3}/><Dot/></Layer>).layers[0]?.stem).toBe(3);
});
