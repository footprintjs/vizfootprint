// @vitest-environment jsdom
/**
 * PROPERTY, seeded (a failing seed is run again by its number): NOTHING IN A NOTE LEAVES ITS QUOTE, rendered the
 * way a reader sees it — `toStory`'s Markdown through storydeck's own `assemblePost` (its markdown-it, its settings,
 * its section split), parsed as HTML.
 *
 * Each case is a one-note story whose title, words and author's name are made of pieces that end lines (LF, CR,
 * CRLF, and a Unicode line separator CommonMark does not end a line at), open blocks (`#`, `-`, `1.`, `>`, a fence,
 * a rule, a table bar, four spaces), forge storydeck's section marker, or try HTML.
 *
 * The oracle is the shape the post must keep, not the code: the note's section renders as its step list, then ONE
 * blockquote holding everything the note says; no other section appears; no raw HTML element appears.
 */
import { describe, expect, it } from 'vitest';
import { assemblePost } from 'storydeck';
import { mapPollState, type RawPollState } from 'vizfootprint-ui';
import { toStory } from 'vizfootprint-ui/story';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = ['ok', 'Eve', ' ', '\n', '\r', '\r\n', '\n\n', '\r\r', ' ', '# ', '## x', '- ', '* ', '1. ', '> ', '```', '~~~', '---', '***', '| a | b |', '    ', '\t', '=', '<!--section:x-->', '<!-- section: y -->', '<h1>', '</blockquote>', '<script>', '`', '\\', '**'];

const text = (r: () => number): string => Array.from({ length: 1 + Math.floor(r() * 8) }, () => PIECES[Math.floor(r() * PIECES.length)]!).join('');

function postOf(seed: number) {
  const r = mulberry32(seed);
  const title = r() < 0.6 ? text(r) : undefined;
  const caption = text(r);
  const by = r() < 0.7 ? text(r) : undefined;
  const author = { kind: 'human', ...(by === undefined ? {} : { by }) };
  const records = [
    { id: '1', parent: null, viewId: 'bar', kind: 'point', field: 'category', value: 'A', cause: { requestedBy: 'user', intent: 'pick a' } },
    { id: '2', parent: '1', viewId: 'prose:note:n', kind: 'point', field: 'caption', value: { text: caption, author }, cause: { requestedBy: 'user', intent: 'write a note' } },
    ...(title === undefined ? [] : [{ id: '3', parent: '2', viewId: 'prose:note:n', kind: 'point', field: 'title', value: { text: title, author }, cause: { requestedBy: 'user', intent: 'title it' } }]),
  ];
  const tip = records[records.length - 1]!.id;
  const raw = { defaultTable: 'data', records, bookmarks: [], head: tip, paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip, steps: records.length, lastTs: records.length, active: true }] } } as unknown as RawPollState;
  return toStory(mapPollState(raw));
}

describe('a note’s words, title and author stay inside its quote, as storydeck renders the post', () => {
  for (let seed = 1; seed <= 300; seed++) {
    it(`seed ${seed}`, () => {
      const post = postOf(seed);
      const assembled = assemblePost({ meta: post.meta, sections: post.sections, bodyMd: post.bodyMd, deckSlides: post.deckSlides });
      // one note, one section: no words split the post
      expect(assembled.sections.map((s) => s.key)).toEqual(post.sections.map((s) => s.key));
      expect(post.sections).toHaveLength(1);
      const body = document.createElement('div');
      body.innerHTML = assembled.sections[0]!.body;
      // the steps, then ONE quote: nothing the note says is a block of its own outside it
      expect([...body.children].map((el) => el.tagName)).toEqual(['P', 'UL', 'BLOCKQUOTE']);
      expect(body.children[0]!.textContent).toBe('How we got here:');
      expect([...body.children[1]!.children].map((li) => li.textContent)).toEqual(post.bookmarks[0]!.steps.map((s) => s.sentence));
      // the byline is inside the quote too, so the whole note — title, words, byline — is
      const quote = body.children[2]!;
      expect(quote.textContent).toContain('— by'); // (a fence the words opened may hold it as code: still in the quote)
      // markdown-it is set `html: false`: no element a note's words name is ever made
      expect(body.querySelectorAll('script').length).toBe(0);
    });
  }
});
