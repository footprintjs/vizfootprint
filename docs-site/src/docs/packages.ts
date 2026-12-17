import library from '../../../package.json' with { type: 'json' };

export const VERSION = library.version;
export const TAG = `v${VERSION}`;
export const RELEASES = 'https://github.com/footprintjs/vizfootprint/releases';
export const DOWNLOAD = `${RELEASES}/download/${TAG}`;
export const archive = (name: string) => `${name}-${VERSION}.tgz`;

/** Switch after the four packages pass installation by name on npm. */
export const ON_NPM = false;

export const INSTALL = ON_NPM
  ? 'npm install vizfootprint vizfootprint-ui footprintjs@^15 foottrace@^3.1'
  : [
      'shasum -a 256 -c SHA256SUMS &&',
      `  npm install ./${archive('vizfootprint')} ./${archive('vizfootprint-ui')} footprintjs@^15 foottrace@^3.1`,
    ].join('\n');
