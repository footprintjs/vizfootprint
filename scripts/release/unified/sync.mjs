import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { publicManifest } from './manifest.mjs';
import { readRelease } from '../lockstep.mjs';

const root = new URL('../../../', import.meta.url);
const manifest = publicManifest(readRelease(fileURLToPath(root)));
writeFileSync(new URL('package.json', root), JSON.stringify(manifest, null, 2) + '\n');
