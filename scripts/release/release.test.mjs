/**
 * The release rules, run on the committed manifests and on tables of broken ones. Pure: no npm,
 * no network, so it runs in any sandbox. `npm run check:release-install` is the end-to-end proof.
 *
 * | case                                         | what the rule says                                  |
 * |----------------------------------------------|-----------------------------------------------------|
 * | the committed checkout                       | nothing: one version, peers at ^version, LICENSEs   |
 * | one package bumped, three not                | the four versions, named                            |
 * | a first-party peer at `*` or an older caret  | the range it must be                                |
 * | a sibling developed against another version  | the workspace sibling's version                     |
 * | no LICENSE, a different one, or not in files | which package                                       |
 * | the lock left behind (versions or ranges)    | which entry, and which names; npm repairs it        |
 * | a studio hoisted beside an old core          | it loads the old core and UI                        |
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHECKSUM_FILES, checksumText } from './checksums.mjs';
import { PACKAGES, lockstepProblems, readRelease, releaseVersion } from './lockstep.mjs';
import { placementProblems, resolveFrom } from './placement.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const committed = readRelease(ROOT);
const FIRST_PARTY = PACKAGES.map((p) => p.name);

describe('the committed checkout is one release', () => {
  it('the four packages carry the core\'s version', () => {
    const versions = committed.packages.map((p) => [p.manifest.name, p.manifest.version]);
    const core = committed.packages[0].manifest.version;
    expect(versions).toEqual(FIRST_PARTY.map((name) => [name, core]));
    expect(releaseVersion(committed)).toBe(core);
  });

  it('every first-party peer range is a caret on the release it ships in', () => {
    const version = releaseVersion(committed);
    const peers = committed.packages.flatMap((p) =>
      Object.entries(p.manifest.peerDependencies ?? {})
        .filter(([name]) => FIRST_PARTY.includes(name))
        .map(([name, range]) => `${p.manifest.name} -> ${name} ${range}`),
    );
    expect(peers).toEqual([
      `vizfootprint-ui -> vizfootprint ^${version}`,
      `vizfootprint-studio -> vizfootprint ^${version}`,
      `vizfootprint-vega-lite -> vizfootprint ^${version}`,
    ]);
  });

  it('keeps the StoryDeck alias optional on both the public package and Studio', () => {
    for (const dir of ['.', 'studio']) {
      const { manifest } = committed.packages.find(pkg => pkg.dir === dir);
      expect(manifest.peerDependencies.storydeck).toBe('^0.14.1 || ^0.43.0 || ^0.44.0 || ^0.45.0');
      expect(manifest.peerDependenciesMeta.storydeck.optional).toBe(true);
      expect(manifest.dependencies?.storydeck).toBeUndefined();
      expect(manifest.devDependencies.storydeck).toBe('npm:footprint-storydeck@^0.14.1');
    }
  });

  it('builds one public package from the four named workspaces', () => {
    expect(FIRST_PARTY).toEqual(['vizfootprint', 'vizfootprint-ui', 'vizfootprint-studio', 'vizfootprint-vega-lite']);
    expect(committed.packages[0].manifest.workspaces).toEqual(PACKAGES.slice(1).map(p => p.dir));
    for (const { manifest } of committed.packages.slice(2)) {
      expect(manifest.devDependencies['vizfootprint-ui']).toBeUndefined();
    }
    for (const dir of ['demo-agent', 'docs-site', 'demo/education/live']) {
      expect(JSON.parse(readFileSync(new URL('../../' + dir + '/package.json', import.meta.url), 'utf8')).private).toBe(true);
    }
  });

  it.each([
    ['private', true], ['publishConfig', { access: 'restricted', registry: 'https://registry.npmjs.org/' }],
    ['publishConfig', { access: 'public', registry: 'https://example.org/' }], ['publishConfig', undefined],
  ])('refuses an unsafe %s setting before packing', (field, value) => {
    const release = structuredClone(committed);
    release.packages[0].manifest[field] = value;
    expect(lockstepProblems(release)).toContain('vizfootprint must be public on the npm registry');
  });

  it.each([1, 2, 3])('refuses a publishable internal workspace %s', index => {
    const r = structuredClone(committed);
    const { manifest } = r.packages[index];
    delete manifest.private;
    expect(lockstepProblems(r)).toContain(manifest.name + ' must be a private workspace');
  });

  it('refuses renamed, extra and missing publish targets', () => {
    for (const mutate of [
      list => { list[1].manifest.name = 'another-name'; },
      list => list.push(list[1]),
      list => list.pop(),
    ]) {
      const release = structuredClone(committed);
      mutate(release.packages);
      expect(lockstepProblems(release)).toContain('release packages must match the four approved names and directories');
    }
  });

  it('breaks no rule: versions, peers, siblings, LICENSE files and the lock agree', () => {
    expect(lockstepProblems(committed)).toEqual([]);
  });
});

describe('lockstepProblems names each break', () => {
  const v = releaseVersion(committed);
  const other = String(Number(v.split('.')[0]) + 1) + '.0.0';
  /** A copy of the committed release with one change applied. */
  const broken = (change) => {
    const copy = structuredClone(committed);
    change(copy, (dir) => copy.packages.find((p) => p.dir === dir));
    return lockstepProblems(copy);
  };
  const table = [
    {
      case: 'one package bumped, three not',
      change: (r, at) => { at('studio').manifest.version = other; },
      expected: [
        `the four packages must share one version; they have vizfootprint ${v}, vizfootprint-ui ${v}, vizfootprint-studio ${other}, vizfootprint-vega-lite ${v}`,
        `vizfootprint-studio names vizfootprint "^${v}" as a peer; it ships in ${other}, so the range is "^${other}"`,
        `package-lock.json holds vizfootprint-studio at ${v}; its package.json says ${other}`,
      ],
    },
    {
      case: 'a peer left at *',
      change: (r, at) => { at('studio').manifest.peerDependencies.vizfootprint = '*'; },
      expected: [
        `vizfootprint-studio names vizfootprint "*" as a peer; it ships in ${v}, so the range is "^${v}"`,
        `package-lock.json's peerDependencies for vizfootprint-studio differ from its package.json at vizfootprint; run npm install --package-lock-only`,
      ],
    },
    {
      case: 'a peer on an older release',
      change: (r, at) => { at('bridges/vega-lite').manifest.peerDependencies['vizfootprint-ui'] = '^5.4.0'; },
      expected: [
        `vizfootprint-vega-lite names vizfootprint-ui "^5.4.0" as a peer; it ships in ${v}, so the range is "^${v}"`,
        `package-lock.json's peerDependencies for vizfootprint-vega-lite differ from its package.json at vizfootprint-ui; run npm install --package-lock-only`,
      ],
    },
    {
      case: 'an exact peer (not the caret)',
      change: (r, at) => { at('ui').manifest.peerDependencies.vizfootprint = v; },
      expected: [
        `vizfootprint-ui names vizfootprint "${v}" as a peer; it ships in ${v}, so the range is "^${v}"`,
        `package-lock.json's peerDependencies for vizfootprint-ui differ from its package.json at vizfootprint; run npm install --package-lock-only`,
      ],
    },
    {
      case: 'a sibling developed against 0.0.0',
      change: (r, at) => { at('ui').manifest.devDependencies['vizfootprint-vega-lite'] = '0.0.0'; },
      expected: [
        `vizfootprint-ui develops against vizfootprint-vega-lite "0.0.0"; the workspace sibling is "${v}"`,
        `package-lock.json's devDependencies for vizfootprint-ui differ from its package.json at vizfootprint-vega-lite; run npm install --package-lock-only`,
      ],
    },
    {
      case: 'a third-party peer is not the rule\'s business',
      change: (r, at) => { at('ui').manifest.peerDependencies.react = '*'; r.lock.packages.ui.peerDependencies.react = '*'; },
      expected: [],
    },
    {
      case: 'no LICENSE file',
      change: (r, at) => { at('bridges/vega-lite').license = null; },
      expected: ['vizfootprint-vega-lite has no LICENSE file in bridges/vega-lite, so its archive ships none'],
    },
    {
      case: 'a LICENSE that differs',
      change: (r, at) => { at('ui').license += 'x'; },
      expected: ['vizfootprint-ui\'s LICENSE differs from the repository\'s'],
    },
    {
      case: 'LICENSE not listed in files',
      change: (r, at) => { at('studio').manifest.files = at('studio').manifest.files.filter((f) => f !== 'LICENSE'); },
      expected: ['vizfootprint-studio does not list LICENSE in "files"'],
    },
    {
      case: 'a lock entry left behind',
      change: (r) => { r.lock.packages.ui.version = '0.0.0'; },
      expected: [`package-lock.json holds vizfootprint-ui at 0.0.0; its package.json says ${v}`],
    },
    {
      case: 'the lock\'s copy of a range left behind, the manifest moved on',
      change: (r, at) => {
        at('studio').manifest.dependencies = { left: '1.0.0' };
        r.lock.packages['bridges/vega-lite'].dependencies.vega = '6.1.0';
      },
      expected: [
        `package-lock.json's dependencies for vizfootprint-studio differ from its package.json at left; run npm install --package-lock-only`,
        `package-lock.json's dependencies for vizfootprint-vega-lite differ from its package.json at vega; run npm install --package-lock-only`,
      ],
    },
    {
      case: 'a lock with no entry',
      change: (r) => { delete r.lock.packages['bridges/vega-lite']; },
      expected: ['package-lock.json has no entry for vizfootprint-vega-lite (bridges/vega-lite)'],
    },
    {
      case: 'the lock\'s own version left behind',
      change: (r) => { r.lock.version = '5.4.0'; },
      expected: [`package-lock.json's own version is 5.4.0; the core's is ${v}`],
    },
  ];
  for (const row of table) {
    it(row.case, () => expect(broken(row.change)).toEqual(row.expected));
  }

  it('a release bumped by hand, with only the lock\'s versions moved, names every stale range in the lock', () => {
    const problems = broken((r) => {
      // The next minor of the checkout's own version, so the bump moves something in every release.
      const [major, minor] = r.packages[0].manifest.version.split('.').map(Number);
      const next = `${major}.${minor + 1}.0`;
      for (const p of r.packages) {
        const m = p.manifest;
        m.version = next;
        for (const field of ['peerDependencies', 'devDependencies']) {
          for (const name of Object.keys(m[field] ?? {})) {
            if (FIRST_PARTY.includes(name) && !m[field][name].startsWith('file:')) m[field][name] = field === 'peerDependencies' ? `^${next}` : next;
          }
        }
        r.lock.packages[p.dir === '.' ? '' : p.dir].version = next;
      }
      r.lock.version = next;
    });
    expect(problems).toEqual([
      `package-lock.json's devDependencies for vizfootprint-ui differ from its package.json at vizfootprint-vega-lite; run npm install --package-lock-only`,
      `package-lock.json's peerDependencies for vizfootprint-ui differ from its package.json at vizfootprint; run npm install --package-lock-only`,
      `package-lock.json's peerDependencies for vizfootprint-studio differ from its package.json at vizfootprint; run npm install --package-lock-only`,
      `package-lock.json's peerDependencies for vizfootprint-vega-lite differ from its package.json at vizfootprint; run npm install --package-lock-only`,
    ]);
  });
});

describe('checksumText', () => {
  const abc = new TextEncoder().encode('abc');
  it('writes the digests the published test vectors give for "abc", one line per archive, sorted by name', () => {
    const archives = [{ filename: 'b.tgz', bytes: abc }, { filename: 'a.tgz', bytes: new Uint8Array() }];
    expect(checksumText(archives, 'sha256')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  a.tgz\n' +
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  b.tgz\n',
    );
    expect(checksumText([{ filename: 'b.tgz', bytes: abc }], 'sha512')).toBe(
      'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f  b.tgz\n',
    );
  });
  it('names the two files sha256sum and shasum read', () => {
    expect(CHECKSUM_FILES).toEqual({ sha256: 'SHA256SUMS', sha512: 'SHA512SUMS' });
    expect(createHash('sha256').update(abc).digest('hex')).toMatch(/^ba7816bf/);
  });
});

describe('placement: where npm put the release, and what each package loads from there', () => {
  const pkg = (version, peers) => ({ version, ...(peers ? { peerDependencies: peers } : {}) });
  // Reproduce the former split packages independently of today's private build workspaces.
  const splitPeers = { vizfootprint: '^5.5.0', 'vizfootprint-ui': '^5.5.0' };
  const V = '5.5.0';
  /** The fault a host met: the studio and bridge hoisted to the root, beside an old core and UI. */
  const hoisted = {
    packages: {
      '': {},
      'node_modules/vizfootprint': pkg('1.0.0'),
      'node_modules/vizfootprint-ui': pkg('1.0.0'),
      'node_modules/vizfootprint-studio': pkg(V, { vizfootprint: '*', 'vizfootprint-ui': '*' }),
      'node_modules/vizfootprint-vega-lite': pkg(V, { vizfootprint: '*', 'vizfootprint-ui': '*' }),
      'node_modules/new-page': { resolved: 'apps/new', link: true },
      'apps/new': pkg('1.0.0'),
      'apps/new/node_modules/vizfootprint': pkg(V),
      'apps/new/node_modules/vizfootprint-ui': pkg(V, { vizfootprint: '*' }),
    },
  };
  const nested = {
    packages: {
      '': {},
      'node_modules/vizfootprint': pkg('1.0.0'),
      'node_modules/vizfootprint-ui': pkg('1.0.0'),
      'apps/new': pkg('1.0.0'),
      'apps/new/node_modules/vizfootprint': pkg(V),
      'apps/new/node_modules/vizfootprint-ui': pkg(V, { vizfootprint: '^5.5.0' }),
      'apps/new/node_modules/vizfootprint-studio': pkg(V, splitPeers),
      'apps/new/node_modules/vizfootprint-vega-lite': pkg(V, splitPeers),
    },
  };

  it('a hoisted studio and bridge load the old core and UI, and each is named', () => {
    expect(placementProblems(hoisted, 'apps/new', V)).toEqual([
      'vizfootprint-studio at node_modules/vizfootprint-studio loads vizfootprint 1.0.0 at node_modules/vizfootprint; the release is 5.5.0',
      'vizfootprint-studio at node_modules/vizfootprint-studio loads vizfootprint-ui 1.0.0 at node_modules/vizfootprint-ui; the release is 5.5.0',
      'vizfootprint-vega-lite at node_modules/vizfootprint-vega-lite loads vizfootprint 1.0.0 at node_modules/vizfootprint; the release is 5.5.0',
      'vizfootprint-vega-lite at node_modules/vizfootprint-vega-lite loads vizfootprint-ui 1.0.0 at node_modules/vizfootprint-ui; the release is 5.5.0',
    ]);
  });

  it('nested beside the new core, the release is whole', () => {
    expect(placementProblems(nested, 'apps/new', V)).toEqual([]);
  });

  it('a package missing, or at another version, is named', () => {
    const lock = structuredClone(nested);
    delete lock.packages['apps/new/node_modules/vizfootprint-vega-lite'];
    lock.packages['apps/new/node_modules/vizfootprint-ui'].version = '5.4.0';
    expect(placementProblems(lock, 'apps/new', V)).toEqual([
      'vizfootprint-ui resolves from apps/new to 5.4.0 at apps/new/node_modules/vizfootprint-ui; the release is 5.5.0',
      'vizfootprint-studio at apps/new/node_modules/vizfootprint-studio loads vizfootprint-ui 5.4.0 at apps/new/node_modules/vizfootprint-ui; the release is 5.5.0',
      'vizfootprint-vega-lite does not resolve from apps/new',
    ]);
  });

  it('a peer that resolves to nothing is named', () => {
    const lock = { packages: { 'node_modules/vizfootprint-studio': pkg(V, { vizfootprint: '^5.5.0', react: '>=18' }) } };
    expect(placementProblems(lock, '', V)).toContain('vizfootprint-studio at node_modules/vizfootprint-studio loads vizfootprint nothing; the release is 5.5.0');
  });

  it('follows a link to the folder it names', () => {
    expect(resolveFrom(hoisted, '', 'new-page')).toEqual({ location: 'apps/new', version: '1.0.0' });
  });

  /**
   * Generated: random install trees, each `resolveFrom` answer checked against Node's walk written
   * a second way (path.posix.dirname up to the root, skipping folders named node_modules).
   */
  it('agrees with Node\'s lookup walk on 500 generated trees', () => {
    let seed = 7;
    const rand = (n) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
    const names = ['a', 'b', 'c'];
    const oracle = (lock, from, name) => {
      let dir = from;
      for (;;) {
        if (posix.basename(dir) !== 'node_modules') {
          const key = dir === '' ? `node_modules/${name}` : `${dir}/node_modules/${name}`;
          if (lock.packages[key]) return key;
        }
        if (dir === '') return null;
        const up = posix.dirname(dir);
        dir = up === '.' ? '' : up;
      }
    };
    for (let t = 0; t < 500; t++) {
      const packages = {};
      const places = [''];
      for (let k = 0; k < 6; k++) {
        const parent = places[rand(places.length)];
        const key = `${parent ? `${parent}/` : ''}node_modules/${names[rand(names.length)]}`;
        packages[key] = { version: `${t}.${k}.0` };
        places.push(key);
      }
      const lock = { packages };
      for (const from of places) {
        for (const name of names) {
          const want = oracle(lock, from, name);
          expect(resolveFrom(lock, from, name)).toEqual(want === null ? null : { location: want, version: packages[want].version });
        }
      }
    }
  });
});
