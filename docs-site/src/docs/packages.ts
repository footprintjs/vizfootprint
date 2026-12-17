import library from '../../../package.json' with { type: 'json' };

export const VERSION = library.version;
export const TAG = `v${VERSION}`;
export const RELEASES = 'https://github.com/footprintjs/vizfootprint/releases';
export const DOWNLOAD = `${RELEASES}/download/${TAG}`;
export const ARCHIVE = `${library.name}-${VERSION}.tgz`;

/** Switch only once this version passes a public install by name. */
export const ON_NPM = false;

export function installCommand(onNpm: boolean): string {
  return onNpm
    ? `npm install ${library.name}`
    : `shasum -a 256 -c SHA256SUMS &&\n  npm install ./${ARCHIVE}`;
}
