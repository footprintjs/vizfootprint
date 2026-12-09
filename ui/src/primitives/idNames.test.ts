import { describe, expect, it } from 'vitest';
import { idNames } from './idNames.js';

describe('idNames: markup compared up to the names of its ids', () => {
  it('names each id by its first appearance and renames every reference to it alike', () => {
    const one = '<g><text id=":r3:-help">keys</text><rect aria-describedby=":r3:-help" aria-label="a > b"></rect></g>';
    const two = '<g><text id=":r9:-help">keys</text><rect aria-describedby=":r9:-help" aria-label="a > b"></rect></g>';
    expect(idNames(one)).toBe('<g><text id="id-1">keys</text><rect aria-describedby="id-1" aria-label="a > b"></rect></g>');
    expect(idNames(one)).toBe(idNames(two));
  });

  it('a list of references, a fragment link and a paint reference are renamed; a name never declared is kept', () => {
    const markup = '<svg><clipPath id="c"></clipPath><text id="t"></text><rect aria-labelledby="t  gone" clip-path="url(#c)" fill="url(#elsewhere)"></rect><a href="#t"></a><a href="#gone"></a><use href="c"></use></svg>';
    expect(idNames(markup)).toBe('<svg><clipPath id="id-1"></clipPath><text id="id-2"></text><rect aria-labelledby="id-2  gone" clip-path="url(#id-1)" fill="url(#elsewhere)"></rect><a href="#id-2"></a><a href="#gone"></a><use href="c"></use></svg>');
  });

  it('two drawings that differ in more than a name still differ; markup with no id is returned as it is', () => {
    expect(idNames('<text id="a">x</text>')).not.toBe(idNames('<text id="b">y</text>'));
    expect(idNames('<text id="a" aria-describedby="a">x</text><text id="b" aria-describedby="a"></text>')).not.toBe(idNames('<text id="a" aria-describedby="a">x</text><text id="b" aria-describedby="b"></text>'));
    const plain = '<g class="x"><rect x="1"></rect>id="not a tag"</g>';
    expect(idNames(plain)).toBe(plain);
  });
});
