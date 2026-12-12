import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { vizToolDescriptors } from 'vizfootprint';
import { LENS_MEMO_DEPTH } from '../../src/agent/overviewReader.ts';
import { here, read, readme, section, word, capital } from './fixture.mjs';

describe('README.md: a count written as a word is the count in the code', () => {
  it('the number of tools, in each of the three places it is written', () => {
    const count = word(vizToolDescriptors().length);
    for (const sentence of [`a fixed list of ${count} tools`, `${capital(count)} tools for an agent`, `The same ${count} tools can be served over MCP`]) {
      expect(readme).toContain(sentence);
    }
  });

  it('the number of positions `since` works from', () => {
    expect(section('Not yet')).toContain(`\`since\` works from the last ${word(LENS_MEMO_DEPTH)} positions the agent read`);
  });

  it('the number of packages, in both places it is written', () => {
    const count = word(1 + JSON.parse(read('./package.json')).workspaces.length);
    expect(section('Not yet')).toContain(`The ${count} packages in this repository are marked \`private\``);
    expect(section('Status and install')).toContain(`Its ${count} packages are`);
  });
});

// ── no link points nowhere ─────────────────────────────────────────────────────

describe('README.md: every link resolves', () => {
  const links = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
  /** GitHub's heading anchor: lower-case, punctuation dropped, spaces to hyphens. */
  const anchors = new Set(
    [...readme.matchAll(/^#{1,6} (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-')),
  );

  it('finds links to check', () => {
    expect(links.length).toBeGreaterThan(20);
  });

  for (const link of new Set(links)) {
    if (/^https?:/.test(link)) continue; // the network is not this test's to reach
    it(link, () => {
      if (link.startsWith('#')) expect(anchors, `no heading makes the anchor ${link}`).toContain(link.slice(1));
      else expect(existsSync(here(`./${link.split('#')[0]}`)), `${link} is not a file in this repository`).toBe(true);
    });
  }
});
