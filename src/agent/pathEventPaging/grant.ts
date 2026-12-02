import type { InteractionSession } from '../../session/index.js';
import type { OverviewReadGrant } from '../port.js';

type Grant = {
  readonly object: OverviewReadGrant; readonly reader: string; readonly revision: string;
  readonly paths: boolean; readonly actors: boolean;
};

function field(object: OverviewReadGrant, key: keyof OverviewReadGrant): unknown {
  return Object.getOwnPropertyDescriptor(object, key)?.value;
}

function readGrant(session: InteractionSession, current: () => OverviewReadGrant | undefined): Grant | undefined {
  try {
    const object = current();
    if (!object || field(object, 'session') !== session || field(object, 'overviewPartSizes') !== true) return undefined;
    const reader = field(object, 'reader'), revision = field(object, 'revision');
    if (typeof reader !== 'string' || reader.length === 0 || reader.length > 256 ||
        typeof revision !== 'string' || revision.length === 0 || revision.length > 256) return undefined;
    return { object, reader, revision, paths: field(object, 'pathEvents') === true, actors: field(object, 'selectionActors') === true };
  } catch {
    return undefined;
  }
}

export function pathEventGrant(session: InteractionSession, current: () => OverviewReadGrant | undefined,
  retire: () => void) {
  let live: Grant | undefined;
  return () => {
    const grant = readGrant(session, current);
    if (live?.object === grant?.object && live?.reader === grant?.reader && live?.revision === grant?.revision &&
        live?.paths === grant?.paths && live?.actors === grant?.actors) return live;
    retire();
    live = grant;
    return live;
  };
}
