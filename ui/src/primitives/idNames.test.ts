import { describe, expect, it } from 'vitest';
import { idNames, readIdNames } from './idNames.js';

/** Whether two markups compare the same up to their id names: `true`, `false`, or the refusal's sentence. */
const same = (a: string, b: string): boolean | string => {
  const [x, y] = [readIdNames(a), readIdNames(b)];
  if ('refused' in x) return x.refused;
  if ('refused' in y) return y.refused;
  return x.markup === y.markup;
};

describe('idNames: markup compared up to the names of its ids, failing closed', () => {
  it('names each id by its first declaration and renames every known reference to it alike', () => {
    const one = '<g><text id=":r3:-help">keys</text><rect aria-describedby=":r3:-help" aria-label="a > b"></rect></g>';
    const two = '<g><text id=":r9:-help">keys</text><rect aria-describedby=":r9:-help" aria-label="a > b"></rect></g>';
    expect(idNames(one)).toBe('<g><text id="id-1">keys</text><rect aria-describedby="id-1" aria-label="a > b"></rect></g>');
    expect(same(one, two)).toBe(true);
  });

  it('renames every reference form it knows: an id list, a fragment link, and url() in its three spellings', () => {
    const markup = (c: string, t: string) => `<svg><clipPath id="${c}"></clipPath><text id="${t}"></text><rect aria-labelledby="${t}  gone" clip-path="url(#${c})" mask="url('#${c}')" style="clip-path: url(&quot;#${c}&quot;)"></rect><a href="#${t}"></a><use xlink:href="#${c}"></use><a href="#gone"></a><td headers="${t}"></td><input list="${t}" form="${t}"><label for="${t}"></label></svg>`;
    expect(idNames(markup('c', 't'))).toBe('<svg><clipPath id="id-1"></clipPath><text id="id-2"></text><rect aria-labelledby="id-2  gone" clip-path="url(#id-1)" mask="url(\'#id-1\')" style="clip-path: url(&quot;#id-1&quot;)"></rect><a href="#id-2"></a><use xlink:href="#id-1"></use><a href="#gone"></a><td headers="id-2"></td><input list="id-2" form="id-2"><label for="id-2"></label></svg>');
    // a correct per-instance layer: every name and every reference changed together
    expect(same(markup('c', 't'), markup(':r1:', ':r2:'))).toBe(true);
  });

  describe('the cases a lenient reading called the same', () => {
    it('an id-reference attribute it knows, still pointing at the old name: different', () => {
      expect(same('<td id="x"></td><td headers="x"></td>', '<td id="y"></td><td headers="x"></td>')).toBe(false);
    });
    it('an attribute it does not know, naming a declared id: refused, naming the id and the place', () => {
      expect(same('<i id="x"></i><i data-for="x"></i>', '<i id="y"></i><i data-for="x"></i>')).toBe('the id "x" is also written in the data-for attribute of a <i>, which this comparison does not rename');
    });
    it('an id selector inside a <style> element: refused', () => {
      expect(same('<style>#a{fill:red}</style><text id="a"></text>', '<style>#a{fill:red}</style><text id="b"></text>')).toBe('the id "a" is also written inside a <style> element, which this comparison does not rename');
      expect(readIdNames('<style>text#a.b{fill:red}</style><text id="a"></text>')).toEqual({ refused: 'the id "a" is also written inside a <style> element, which this comparison does not rename' });
    });
    it('a quoted url("#c") whose clip was renamed but whose reference was not: different', () => {
      const clip = (id: string, to: string) => `<clipPath id="${id}"></clipPath><rect style="clip-path: url(&quot;#${to}&quot;)"></rect>`;
      expect(same(clip('c', 'c'), clip('d', 'd'))).toBe(true);
      expect(same(clip('c', 'c'), clip('d', 'c'))).toBe(false);
    });
    it('a colour that reads as a fragment: refused, never renamed', () => {
      expect(same('<rect id="abc" fill="#abc"></rect>', '<rect id="fed" fill="#fed"></rect>')).toBe('the id "abc" is also written in the fill attribute of a <rect>, which this comparison does not rename');
    });
  });

  describe('the cases it already caught stay caught', () => {
    it('a reference moved to another element: different', () => {
      expect(same('<i id="a"></i><b aria-owns="a"></b><u></u>', '<i id="a"></i><b></b><u aria-owns="a"></u>')).toBe(false);
    });
    it('ids swapped while the references were not: different; swapped with their references: the same', () => {
      const base = '<i id="a"></i><i id="b"></i><b aria-describedby="a"></b>';
      expect(same(base, '<i id="b"></i><i id="a"></i><b aria-describedby="a"></b>')).toBe(false);
      expect(same(base, '<i id="b"></i><i id="a"></i><b aria-describedby="b"></b>')).toBe(true);
    });
    it('a reference to a name no longer declared: different', () => {
      expect(same('<i id="a"></i><b aria-describedby="a"></b>', '<i id="z"></i><b aria-describedby="a"></b>')).toBe(false);
    });
    it('a name inside a longer word, a class or a number, is never touched and never refused', () => {
      expect(idNames('<i id="r1" class="vzf-r1 r1x" data-n="2r1_"></i>')).toBe('<i id="id-1" class="vzf-r1 r1x" data-n="2r1_"></i>');
    });
  });

  it('markup with no id is returned as it is, and text is never renamed', () => {
    const plain = '<g class="x"><rect x="1"></rect>id="not a tag"</g>';
    expect(idNames(plain)).toBe(plain);
    expect(same('<text id="a">a</text>', '<text id="b">b</text>')).toBe(false);
    expect(idNames('text')).toBe('text');
  });

  it('a refusal is a thrown sentence where markup is asked for', () => {
    expect(() => idNames('<i id="x" title="x"></i>')).toThrow('markup cannot be compared up to its id names: the id "x" is also written in the title attribute of a <i>, which this comparison does not rename');
  });
});
