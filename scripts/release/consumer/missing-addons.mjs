// Run from an isolated React application with neither optional integration.
import assert from 'node:assert/strict';

await assert.rejects(import('vizfootprint/vega-lite'), /npm install vega@\^6\.2\.0 vega-lite@\^6\.4\.3/);
for (const entry of ['desk', 'make', 'story']) {
  await assert.rejects(import('vizfootprint/studio/' + entry), error => {
    assert.match(error.message, /npm install storydeck@npm:footprint-storydeck@0\.43\.0/);
    assert.match(error.message, /npm install storydeck@npm:footprint-storydeck@0\.14\.1/);
    return true;
  });
}
