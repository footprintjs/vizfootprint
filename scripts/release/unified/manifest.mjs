// The build workspaces own their entry points. Consumers resolve them all
// through the root exports map, including in a linked development checkout.
const modules = new Map([
  ['ui', './ui'],
  ['studio', './studio'],
  ['bridges/vega-lite', './vega-lite'],
]);

function under(dir, target) {
  if (typeof target === 'string') {
    if (!target.startsWith('./') || target.split('/').includes('..')) throw new Error('Invalid workspace target ' + target);
    return './' + dir + target.slice(1);
  }
  return Object.fromEntries(Object.entries(target).map(([condition, value]) => [condition, under(dir, value)]));
}

export function publicManifest({ packages }) {
  const root = structuredClone(packages.find(p => p.dir === '.').manifest);
  const paths = Object.keys(root.exports);
  for (const prefix of modules.values()) {
    for (const path of paths) {
      if (path === prefix || path.startsWith(prefix + '/')) delete root.exports[path];
    }
  }
  for (const [dir, prefix] of modules) {
    const { manifest } = packages.find(p => p.dir === dir);
    for (const [key, entry] of Object.entries(manifest.exports)) {
      if (key !== './package.json') root.exports[prefix + key.slice(1)] = under(dir, entry);
    }
  }
  return root;
}
