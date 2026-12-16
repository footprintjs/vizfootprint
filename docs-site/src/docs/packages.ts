/** Where the packages come from today. One switch, so the day they are on npm is a one-word change. */
export const ON_NPM = false;

export const INSTALL = ON_NPM
  ? 'npm install vizfootprint vizfootprint-ui footprintjs'
  : [
      '# Download the files of the latest release into your app’s folder:',
      '# https://github.com/footprintjs/vizfootprint/releases/latest',
      'shasum -a 256 -c SHA256SUMS',
      'npm install ./vizfootprint-[0-9]*.tgz ./vizfootprint-ui-*.tgz footprintjs@^15',
    ].join('\n');
