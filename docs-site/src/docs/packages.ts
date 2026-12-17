import library from '../../../package.json' with { type: 'json' };

export const VERSION = library.version;
export const TAG = `v${VERSION}`;
export const RELEASES = 'https://github.com/footprintjs/vizfootprint/releases';
export const DOWNLOAD = `${RELEASES}/download/${TAG}`;
export const ARCHIVE = `${library.name}-${VERSION}.tgz`;

/** Only the manual Website build receives a version from the successful public install check. */
export function useNpm(env: NodeJS.ProcessEnv): boolean {
  return env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' &&
    env.VIZ_VERIFIED_NPM_VERSION === VERSION;
}
export const ON_NPM = useNpm(process.env);

export function installCommand(onNpm: boolean): string {
  return onNpm
    ? `npm install ${library.name}`
    : `shasum -a 256 -c SHA256SUMS &&\n  npm install ./${ARCHIVE}`;
}
