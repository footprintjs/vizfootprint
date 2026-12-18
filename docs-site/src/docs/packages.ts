import library from '../../../package.json' with { type: 'json' };

export const VERSION = library.version;
export const TAG = `v${VERSION}`;
export const RELEASES = 'https://github.com/footprintjs/vizfootprint/releases';
export function releaseFiles(version: string) {
  return { download: `${RELEASES}/download/v${version}`, archive: `${library.name}-${version}.tgz` };
}
export const { download: DOWNLOAD, archive: ARCHIVE } = releaseFiles(VERSION);
export const stableVersion = /^\d+\.\d+\.\d+$/;

/** Only the manual Website build receives a version from the successful public install check. */
export function useNpm(env: NodeJS.ProcessEnv, version = VERSION): boolean {
  return stableVersion.test(version) && env.GITHUB_EVENT_NAME === 'workflow_dispatch' && env.GITHUB_REF === 'refs/heads/main' &&
    env.VIZ_VERIFIED_NPM_VERSION === version;
}
export const ON_NPM = useNpm(process.env);

export function installCommand(onNpm: boolean): string {
  return onNpm
    ? `npm install ${library.name}`
    : `shasum -a 256 -c SHA256SUMS &&\n  npm install ./${ARCHIVE}`;
}
