/** Switch after the four packages pass installation by name on npm. */
export const ON_NPM = false;

export const INSTALL = ON_NPM
  ? 'npm install vizfootprint vizfootprint-ui footprintjs@^15 foottrace@^3.1'
  : [
      'shasum -a 256 -c SHA256SUMS',
      'npm install ./vizfootprint-[0-9]*.tgz ./vizfootprint-ui-*.tgz footprintjs@^15 foottrace@^3.1',
    ].join('\n');
