/**
 * The folder's one door, and the laziness it exists for.
 *
 * | case                                             | answer                                                                        |
 * |--------------------------------------------------|-------------------------------------------------------------------------------|
 * | a dynamic `import()` of the door                 | resolves, with exactly the public names below                                 |
 * | what the folder imports                          | its own files and the one shared sentence helper; no React, no `window`        |
 * | who imports the folder statically                | nobody outside it: a chart reaches it only by `import()`, so small charts pay nothing |
 * | the package door                                 | `vizfootprint-ui/scheduler`, built from `src/scheduler/index.ts` into `dist/scheduler.js` |
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.dirname(HERE);
const UI = path.dirname(SRC);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sources(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

/** Every static import or re-export specifier of a file (a dynamic `import()` is not one). */
const staticImports = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/^\s*(?:import|export)\b[^'"]*?from\s+'([^']+)'/gm)].map((match) => match[1] as string);

describe('the door', () => {
  it('loads through a dynamic import, with exactly its public names', async () => {
    const door = await import('./index.js');
    expect(Object.keys(door).sort()).toEqual([
      'ADAPTIVE_CEILING_MS', 'ADAPTIVE_FLOOR_MS', 'ADAPTIVE_GROW_MS', 'FRAME_BUDGET_MS', 'FRAME_MS', 'IDLE_TIMEOUT_MS', 'LOG_LIMIT', 'LONG_FRAME_FACTOR',
      'PRIORITIES', 'QUIET_TURNS', 'SCHEDULER_ADAPTER_STEPS', 'TURN_MS', 'WAIT_TURNS',
      'adaptive', 'animationFrame', 'checkSchedulerAdapter', 'createScheduler', 'fixed', 'idle', 'manual', 'postTask', 'timer',
    ]);
  });

  it('imports only its own files and the shared sentence helper, never React or window', () => {
    const outside = sources(HERE).flatMap((file) =>
      staticImports(file)
        .map((specifier) => (specifier.startsWith('.') ? path.relative(HERE, path.resolve(path.dirname(file), specifier)) : specifier))
        .filter((target) => target.startsWith('..') || !target.endsWith('.js'))
        .map((target) => `${path.relative(HERE, file)} → ${target}`),
    );
    expect(outside).toEqual(['words.ts → ../contract/layers/failure.js']);
    for (const file of sources(HERE)) expect(readFileSync(file, 'utf8'), file).not.toMatch(/\bwindow\s*[.[]|typeof window|from 'react/);
  });

  it('is imported statically by nothing outside the folder', () => {
    const reaching = sources(SRC)
      .filter((file) => !file.startsWith(HERE + path.sep))
      .filter((file) => staticImports(file).some((specifier) => specifier.startsWith('.') && path.resolve(path.dirname(file), specifier).startsWith(HERE)));
    expect(reaching).toEqual([]);
  });

  it('is the package door vizfootprint-ui/scheduler, built into its own file', () => {
    const pkg = JSON.parse(readFileSync(path.join(UI, 'package.json'), 'utf8')) as { exports: Record<string, unknown> };
    expect(pkg.exports['./scheduler']).toEqual({ types: './types/scheduler/index.d.ts', import: './dist/scheduler.js', default: './dist/scheduler.js' });
    expect(readFileSync(path.join(UI, 'build.mjs'), 'utf8')).toMatch(/entryPoints: \['src\/scheduler\/index\.ts'\],\s*format: 'esm',\s*outfile: 'dist\/scheduler\.js'/);
  });
});
