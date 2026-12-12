// Run as a consumer. All bare names here must resolve in that installation.
import { existsSync } from 'node:fs';
import { assets, modules, names } from './selected.mjs';

const failures = [];
for (const name of assets) {
  if (!existsSync(new URL(import.meta.resolve(name)))) failures.push(name + ' missing');
}
for (const name of modules) {
  try { await import(name); }
  catch (error) { failures.push(name + ' → ' + error.message); }
}
for (const [source, symbol] of names) {
  if (!Object.hasOwn(await import(source), symbol)) failures.push(source + ' has no ' + symbol);
}
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
}
