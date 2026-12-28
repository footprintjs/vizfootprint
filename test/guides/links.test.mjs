import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { posix } from 'node:path';
import { vizToolDescriptors } from 'vizfootprint';
import { LENS_MEMO_DEPTH } from '../../src/agent/overviewReader.ts';
import { here, pages, read, readme, section, word, capital } from './fixture.mjs';

describe('the guides: a count written as a word is the count in the code', () => {
  it('the number of tools, in each of the places it is written', () => {
    const count = word(vizToolDescriptors().length);
    const tools = section('What an agent can read and do');
    for (const sentence of [`a fixed list of ${count} tools`, `The same ${count} tools can be served over MCP`]) expect(tools).toContain(sentence);
    expect(section('Where it is going: data → research → story')).toContain(`${capital(count)} tools for an agent`);
    expect(readme).toContain(`An agent works through ${count} tools`);
  });

  it('the number of capabilities the front page promises', () => {
    const capabilities = section('What you can do today').match(/^## /gm);
    expect(readme).toContain(`| ${capital(word(capabilities.length))} capabilities, in one script that you can run |`);
  });

  it('the number of positions `since` works from', () => {
    expect(section('Not yet')).toContain(`\`since\` works from the last ${word(LENS_MEMO_DEPTH)} positions the agent read`);
  });

  it('the single package in the install guide', () => {
    const { workspaces } = JSON.parse(read('./package.json'));
    const install = section('Install');
    expect(install).toContain('One package supplies');
    for (const dir of workspaces) expect(install).not.toContain(JSON.parse(read('./' + dir + '/package.json')).name);
  });
});

// ── no link points nowhere ─────────────────────────────────────────────────────

/** GitHub's heading anchor: lower-case, punctuation dropped, spaces to hyphens. */
const anchor = (heading) => heading.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/ /g, '-');
const anchorsOf = (text) => new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => anchor(heading)));
const GUIDES = [...pages.keys(), 'docs/dashboard-tasks.md'];

describe.each(GUIDES)('%s: every link resolves', (page) => {
  const text = read(page);
  const links = new Set([...text.matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link).filter((link) => !/^https?:/.test(link))); // the network is not this test's to reach

  it('finds links to check', () => {
    expect(links.size).toBeGreaterThan(0);
  });

  for (const link of links) {
    it(link, () => {
      const [path, heading] = link.split('#');
      const target = path === '' ? page : posix.join(posix.dirname(page), path);
      expect(existsSync(here(target)), `${link} is not a file in this repository`).toBe(true);
      if (heading !== undefined && target.endsWith('.md')) expect(anchorsOf(read(target)), `no heading of ${target} makes the anchor #${heading}`).toContain(heading);
    });
  }
});
