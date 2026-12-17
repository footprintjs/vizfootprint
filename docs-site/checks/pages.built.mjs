/** Check the deployed paths and copy after both Astro and Starlight have rendered. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { ON_NPM } from '../src/docs/packages.ts';

const root = 'https://footprintjs.github.io/vizfootprint/';
const dist = new URL('../dist/', import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), 'utf8');
const packages = ['.', 'ui', 'studio', 'bridges/vega-lite'].map((dir) => JSON.parse(read(`../../${dir}/package.json`)));
const { version } = packages[0];
const locations = (file) => [...new JSDOM(read(file), { contentType: 'text/xml' }).window.document.querySelectorAll('loc')].map((el) => el.textContent);

test('every public page appears once in the sitemap and shares its canonical URL and preview', () => {
  const pages = readdirSync(dist, { recursive: true }).filter((path) => path.endsWith('index.html'));
  const urls = pages.map((path) => root + path.slice(0, -'index.html'.length));
  assert.deepEqual(locations('sitemap-index.xml'), [root + 'sitemap-0.xml']);
  assert.deepEqual(locations('sitemap-0.xml').sort(), [...urls].sort());
  for (const [i, file] of pages.entries()) {
    const head = new JSDOM(read(file).split('</head>')[0], { url: urls[i] }).window.document;
    assert.equal(head.querySelectorAll('link[rel=canonical]').length, 1, file);
    assert.equal(head.querySelector('link[rel=canonical]').href, urls[i], file);
    assert.equal(head.querySelector('link[rel=sitemap]').href, root + 'sitemap-index.xml', file);
    assert.equal(head.querySelector('meta[property="og:url"]').content, urls[i], file);
    assert.ok(head.title.includes('VizFootprint') && head.querySelector('meta[name=description]').content, file);
    for (const key of ['property="og:image"', 'name="twitter:image"']) {
      assert.equal(head.querySelector(`meta[${key}]`).content, root + 'social.jpg', file);
    }
  }
  assert.ok(readFileSync(new URL('social.jpg', dist)).length > 0);
});

test('the homepage identifies the source project and the version the guides describe', () => {
  const home = JSDOM.fragment(read('index.html'));
  const about = JSON.parse(home.querySelector('script[type="application/ld+json"]').textContent);
  assert.equal(about['@type'], 'SoftwareSourceCode');
  assert.equal(about.codeRepository, 'https://github.com/footprintjs/vizfootprint');
  assert.equal(about.url, root);
  assert.equal(about.version, version);
  assert.ok(home.querySelector('a[href="/vizfootprint/third-party-notices.txt"]'));
});

test('both install guides use the selected distribution and its matching commands', () => {
  const releases = 'https://github.com/footprintjs/vizfootprint/releases';
  const tag = `v${version}`;
  const files = packages.map(({ name, version }) => `${name}-${version}.tgz`);
  for (const path of ['start/index.html', 'packages/index.html']) {
    const guide = JSDOM.fragment(read(path));
    const links = [...guide.querySelectorAll('a')].map((link) => link.href);
    const code = guide.querySelector('pre[data-language="sh"]').textContent.replace(/\s+/g, ' ');
    if (ON_NPM) {
      assert.equal(code, 'npm install vizfootprint vizfootprint-ui footprintjs@^15 foottrace@^3.1');
      assert.ok(links.includes(releases), path);
      continue;
    }
    assert.ok(links.includes(`${releases}/tag/${tag}`), path);
    for (const file of [...files, 'SHA256SUMS']) {
      assert.ok(links.includes(`${releases}/download/${tag}/${file}`), file);
    }
    assert.equal(code, `shasum -a 256 -c SHA256SUMS && npm install ./${files[0]} ./${files[1]} footprintjs@^15 foottrace@^3.1`);
    assert.doesNotMatch(guide.textContent, /npm install vizfootprint/);
  }
});
