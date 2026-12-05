import { expect, it } from 'vitest';
import { scatterLabels } from './index.js';
import { placeCaptions, type LabelPoint } from './layout.js';

const box = { left: 0, right: 240, top: 0, bottom: 120 };
const point = (text: string, kept = true): LabelPoint => ({ x: 100, y: 60, text, kept });

it('keeps bright captions first, gives each side to one name and preserves every point', () => {
  const captions = placeCaptions([point('First', false), point('Second'), point('Third')], box);
  expect(captions[0]).toBeUndefined();
  expect(captions[1]!.x).toBeGreaterThan(100);
  expect(captions[2]!.x + captions[2]!.width).toBeLessThan(100);
});

it('keeps captions clear of nearby unnamed dots and the plot edges', () => {
  const [caption, unnamed, outside, tooLong] = placeCaptions([
    point('near'), {x:124, y:60, kept:true}, {...point('outside'), x:-1}, {...point('X'.repeat(50)), y:5},
  ], box);
  expect(caption!.x + caption!.width).toBeLessThan(100);
  expect([unnamed, outside, tooLong]).toEqual([undefined, undefined, undefined]);
  expect(placeCaptions([point('tiny')], {...box, top:55, bottom:64})[0]).toBeUndefined();
});

it('reads own text and finite numeric cells without inventing a missing name', () => {
  const values = ['North', 0, '', '  ', null, false, {}, NaN, Infinity];
  const data = values.map((v, i) => ({ id:String(i), x:100, y:60, row:{name:v} }));
  const labels = scatterLabels([...data, {id:'no row',x:10,y:10}, {id:'inherited',x:12,y:10,row:Object.create({name:'foreign'})}],
    'name', n=>n, n=>n, box, row=>row['name'] !== 'North');
  expect(labels.map(label=>label.text)).toEqual(['North','0',undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined,undefined]);
  expect(labels[0]!.kept).toBe(false);
  expect(labels.at(-2)!.kept).toBe(true);
});
