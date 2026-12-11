/**
 * `npm run check:release-install` — proves a host with an OLD core at its root installs this
 * release's four archives (`release/`, from `npm run pack:release`) so the studio and the bridge
 * load the release's core and UI, not the old ones.
 *
 * It builds a scratch npm project: the root depends on a core 1.0.0 and a UI 1.0.0 (made up here,
 * the shape an older page leaves behind), and a workspace (the new page) depends on the four
 * archives and on every other package they need, each a local stub at the version this checkout
 * installed. It then runs `npm install --package-lock-only --offline` (no registry, no network)
 * and reads the lock.
 *
 * The control: the same project with the UI, studio and bridge archives repacked with EVERY
 * first-party peer at `*` (the old manifests) must show the fault (the studio loads the old core).
 * If it does not, the proof cannot tell, and says so. This proves placement for the release as a
 * whole; it is not a guard on each range. A package with one peer set back to `*` and another still
 * at the caret can still be nested by that other peer, so this proof may pass; `lockstepProblems`
 * (`release.test.mjs`, and the refusal in `pack:release`) is what catches a single range.
 * Both scratch projects are removed at the end; `--keep` keeps them.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PACKAGES, readRelease, releaseVersion } from './lockstep.mjs';
import { placementProblems } from './placement.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OLD = '1.0.0';
const WORKSPACE = 'apps/new';
const FIRST_PARTY = new Set(PACKAGES.map((p) => p.name));

const run = (cmd, args, cwd, env = {}) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, npm_config_update_notifier: 'false', ...env }, shell: process.platform === 'win32' });

const writeJson = (path, value) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
};

/** Packs a folder holding one package.json into `into`; returns the archive's file name. */
function packFolder(folder, into, cache) {
  const [report] = JSON.parse(run('npm', ['pack', folder, '--json', '--ignore-scripts', '--pack-destination', into], into, { npm_config_cache: cache }));
  return report.filename;
}

/** Every package outside the four that the archives need installed: dependencies and required peers. */
function thirdParty(manifests) {
  const names = new Set();
  for (const m of manifests) {
    for (const name of Object.keys(m.dependencies ?? {})) names.add(name);
    for (const name of Object.keys(m.peerDependencies ?? {})) {
      if (!m.peerDependenciesMeta?.[name]?.optional) names.add(name);
    }
  }
  return [...names].filter((n) => !FIRST_PARTY.has(n)).sort();
}

/** One scratch host; returns the lock npm wrote. `archives` maps each first-party name to its archive path. */
function installHost(dir, archives, stubs, cache) {
  const store = join(dir, 'archives');
  mkdirSync(store, { recursive: true });
  const old = {};
  for (const [name, extra] of [['vizfootprint', {}], ['vizfootprint-ui', { peerDependencies: { vizfootprint: '*' } }]]) {
    writeJson(join(dir, 'old', name, 'package.json'), { name, version: OLD, license: 'MIT', ...extra });
    old[name] = `file:archives/${packFolder(join(dir, 'old', name), store, cache)}`;
  }
  // The stubs are the new page's own dependencies, as a page names the packages it uses. Declared
  // there, npm reads each peer's manifest from the stub's archive. Declared only at the root, npm
  // 10.9 and 11.19 ask the registry for the archives' peers (react@>=18) and, offline, fail with
  // ERESOLVE "react@undefined"; 11.21 does not ask.
  const wanted = {};
  for (const [name, version] of Object.entries(stubs)) {
    writeJson(join(dir, 'stubs', name, 'package.json'), { name, version, license: 'MIT' });
    wanted[name] = `file:../../archives/${packFolder(join(dir, 'stubs', name), store, cache)}`;
  }
  for (const [name, archive] of Object.entries(archives)) {
    const file = archive.split(/[\\/]/).pop();
    writeFileSync(join(store, file), readFileSync(archive));
    wanted[name] = `file:../../archives/${file}`;
  }
  writeJson(join(dir, 'package.json'), { name: 'host', version: '1.0.0', private: true, workspaces: [WORKSPACE], dependencies: old });
  writeJson(join(dir, WORKSPACE, 'package.json'), { name: 'new-page', version: '1.0.0', private: true, dependencies: wanted });
  run('npm', ['install', '--package-lock-only', '--offline', '--ignore-scripts', '--no-audit', '--no-fund'], dir, { npm_config_cache: cache });
  return JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
}

/** The control's archives: the UI, studio and bridge repacked with every first-party peer at `*`. */
function starPeerArchives(dir, archives, cache) {
  const out = {};
  for (const [name, archive] of Object.entries(archives)) {
    if (name === 'vizfootprint') {
      out[name] = archive;
      continue;
    }
    const folder = join(dir, 'unpacked', name);
    mkdirSync(folder, { recursive: true });
    run('tar', ['-xzf', archive, '-C', folder], dir);
    const manifestPath = join(folder, 'package', 'package.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    for (const peer of Object.keys(manifest.peerDependencies ?? {})) {
      if (FIRST_PARTY.has(peer)) manifest.peerDependencies[peer] = '*';
    }
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
    mkdirSync(join(dir, 'repacked'), { recursive: true });
    out[name] = join(dir, 'repacked', packFolder(join(folder, 'package'), join(dir, 'repacked'), cache));
  }
  return out;
}

function main(argv) {
  const release = readRelease(ROOT);
  const version = releaseVersion(release);
  if (version === null) throw new Error('the four packages do not share one version; run npm run pack:release to see why');
  const archives = Object.fromEntries(PACKAGES.map(({ name }) => [name, join(ROOT, 'release', `${name}-${version}.tgz`)]));
  const missing = Object.values(archives).filter((a) => !existsSync(a));
  if (missing.length > 0) {
    console.error(`check:release-install needs the archives of ${version}; run npm run pack:release first. Missing:\n  ${missing.join('\n  ')}`);
    process.exit(1);
  }
  const stubs = Object.fromEntries(
    thirdParty(release.packages.map((p) => p.manifest)).map((name) => [name, JSON.parse(readFileSync(join(ROOT, 'node_modules', name, 'package.json'), 'utf8')).version]),
  );

  const scratch = mkdtempSync(join(tmpdir(), 'vzf-install-proof-'));
  const cache = join(scratch, 'npm-cache');
  try {
    const lock = installHost(join(scratch, 'release'), archives, stubs, cache);
    const control = installHost(join(scratch, 'control'), starPeerArchives(join(scratch, 'mutant'), archives, cache), stubs, cache);
    const failures = [];
    for (const [label, l] of [['release', lock], ['control', control]]) {
      const rootCore = l.packages['node_modules/vizfootprint']?.version;
      if (rootCore !== OLD) failures.push(`${label}: the host's root core is ${rootCore}, not the old ${OLD}, so the case was not built`);
    }
    const problems = placementProblems(lock, WORKSPACE, version);
    failures.push(...problems.map((p) => `release: ${p}`));
    const controlProblems = placementProblems(control, WORKSPACE, version);
    if (controlProblems.length === 0) failures.push('control: the archives with "*" peers installed whole too, so this proof cannot tell a fixed release from the old one');
    if (failures.length > 0) {
      console.error(`check:release-install failed:\n${failures.map((f) => `  - ${f}`).join('\n')}`);
      process.exitCode = 1;
      return;
    }
    const at = (name) => Object.keys(lock.packages).find((k) => k.endsWith(`node_modules/${name}`) && lock.packages[k].version === version);
    console.log(
      `release ${version} installs whole beside a root core ${OLD} (stubs: ${Object.entries(stubs).map(([n, v]) => `${n}@${v}`).join(', ')}):\n` +
        PACKAGES.map(({ name }) => `  ${name} at ${at(name)}`).join('\n') +
        `\ncontrol, the same archives with "*" peers, shows the fault:\n${controlProblems.map((p) => `  ${p}`).join('\n')}`,
    );
  } finally {
    if (argv.includes('--keep')) console.log(`kept ${scratch}`);
    else rmSync(scratch, { recursive: true, force: true });
  }
}

main(process.argv.slice(2));
