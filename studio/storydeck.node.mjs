// Only the three Studio entries with a story stage load this peer.
// npm's unaliased storydeck package is a different project.
const advice = [
  'VizFootprint Studio needs the StoryDeck alias.',
  'Without FootPrintJS, or with FootPrintJS 16 or 17, run npm install storydeck@npm:footprint-storydeck@0.45.0.',
  'With FootPrintJS 15.3.0 and Foottrace 4 run npm install storydeck@npm:footprint-storydeck@0.44.0.',
  'With FootPrintJS 15 and Foottrace 3 run npm install storydeck@npm:footprint-storydeck@0.43.0.',
  'With FootPrintJS 14 run npm install storydeck@npm:footprint-storydeck@0.14.1.',
].join(' ');
const peer = await import('storydeck').catch(cause => {
  if (cause.code !== 'ERR_MODULE_NOT_FOUND' || !/['/]storydeck['/]/.test(cause.message)) throw cause;
  throw new Error(advice, { cause });
});
export const { ScrollyView, assemblePost } = peer;
if (typeof ScrollyView !== 'function' || typeof assemblePost !== 'function') throw new Error(advice);
