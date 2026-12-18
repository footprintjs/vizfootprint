// Stage npm's selected files without editing the developer checkout. The
// published package cannot run the private workspaces' prepare scripts.
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { installCode } from './artifacts.mjs';
import { installGuide, isGuide } from '../../guides/release-links.mjs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export function forInstall({ scripts, workspaces, devDependencies, ...manifest }) {
  return manifest;
}

export function packWorkspace(npm, root, manifest, destination) {
  const command = ['pack', '--workspaces=false', '--json', '--ignore-scripts'];
  const [plan] = JSON.parse(npm([...command, '--dry-run'], true));
  const stage = mkdtempSync(join(tmpdir(), 'vizfootprint-pack-'));
  try {
    const included = new Set(plan.files.map(file => file.path));
    for (const { path } of plan.files) {
      if (path === 'package.json') continue;
      assert(!path.startsWith('/') && !path.split(/[\\/]/).includes('..'), path);
      const target = join(stage, path);
      mkdirSync(dirname(target), { recursive: true });
      const input = join(root, path);
      if (isGuide(path)) {
        writeFileSync(target, installGuide(path, readFileSync(input, 'utf8'), included, manifest.version));
      } else if (/\.(?:js|cjs|d\.ts)$/.test(path)) {
        writeFileSync(target, installCode(path, readFileSync(input, 'utf8')));
      } else copyFileSync(input, target);
    }
    writeFileSync(join(stage, 'package.json'), JSON.stringify(forInstall(manifest), null, 2) + '\n');
    const reports = JSON.parse(npm([...command, '--pack-destination', destination], true, stage));
    assert.deepEqual(reports[0].files.map(f => f.path).sort(), plan.files.map(f => f.path).sort(),
      'Staging the consumer manifest changed the package inventory');
    return reports;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
