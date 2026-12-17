// Node loads the optional engines only through the bridge. Browser bundlers
// resolve the two imports directly so script builds need no top-level await.
const [engine, compiler] = await Promise.all([import('vega'), import('vega-lite')]).catch(cause => {
  if (cause.code !== 'ERR_MODULE_NOT_FOUND' || !/^Cannot find package 'vega(?:-lite)?'/.test(cause.message)) throw cause;
  throw new Error('vizfootprint/vega-lite requires both engines. Run npm install vega@^6.2.0 vega-lite@^6.4.3', { cause });
});

export const { changeset, parse, splitAccessPath, View } = engine;
export const { compile } = compiler;
