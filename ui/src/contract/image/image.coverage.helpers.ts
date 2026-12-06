/**
 * THE PICTURE FIXTURE, THE REAL WAY: a declared dashboard (one table, one view,
 * one resource, one picture), built by the library's own build door, a session
 * and the store a host reads it through, and the renderer bound with
 * `bindRenderer` the way the contract says — the picture out of `dashboard.def`,
 * the bytes out of `dashboard.resource(name)`, the held version off the store.
 *
 * jsdom makes no object URLs, so each test installs a pair that records what
 * was made and revoked (`installObjectUrls`).
 *
 * Test-only (`*.coverage.helpers.*` is outside the coverage gate, like the other
 * helpers in this folder's parent).
 */
import { vi, type Mock } from 'vitest';
import { buildDashboard, buildDashboardAsync, type DashboardDef, type SourceAdapter } from 'vizfootprint/def';
import type { ResourceSnapshot } from 'vizfootprint/source';
import { createSessionView, sessionSource } from '../../adapter/index.js';
import { bindRenderer, type BindResult } from '../bind.js';
import { emptySelection } from '../selection.js';
import type { RenderResource, RenderState, RendererCallbacks } from '../types.js';
import { imageRenderer } from './imageRenderer.js';

/** A real 1×1 PNG. */
export const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
export const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46]);
export const WEBP = new TextEncoder().encode('RIFF$\u0000\u0000\u0000WEBPVP8 ');
/** An SVG that carries a script: drawn by `<img>`, it can never run it. */
export const SVG = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><script>window.ran = true</script><rect width="10" height="10"/></svg>';

export const PICTURE = { viewId: 'cell', resource: 'micrograph', type: 'png', alt: 'A dividing cell, stained blue', source: 'Example lab, 2026' } as const;
export const SIZE = { width: 320, height: 200 };

/** The definition: one inline table (its rows play no part in a picture), one view, one resource, one picture. */
export function pictureDef(resource: unknown, picture: unknown = PICTURE): DashboardDef {
  return {
    meta: { title: 'picture' },
    data: { d: { rows: [{ id: 'r1', v: 1 }] } },
    defaultTable: 'd',
    actors: { cell: { actor: 'user', label: 'Micrograph' } },
    resources: { micrograph: resource },
    pictures: [picture],
  } as DashboardDef;
}

/** The object URLs made and revoked in this test — jsdom has none of its own. */
export function installObjectUrls(): { made: Blob[]; revoked: string[]; create: Mock; uninstall: () => void; withdraw: () => void } {
  const made: Blob[] = [];
  const revoked: string[] = [];
  const create = vi.fn((blob: Blob) => {
    made.push(blob);
    return `blob:test/${made.length}`;
  });
  const saved = { createObjectURL: Object.getOwnPropertyDescriptor(URL, 'createObjectURL'), revokeObjectURL: Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL') };
  const put = (createObjectURL: unknown, revokeObjectURL: unknown): void => {
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true, writable: true });
  };
  put(create, (url: string) => void revoked.push(url));
  /** Put back whatever the environment had (Node has its own pair, for its own Blob only). */
  const uninstall = (): void => {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor === undefined) delete (URL as unknown as Record<string, unknown>)[key];
      else Object.defineProperty(URL, key, descriptor);
    }
  };
  /** An environment with no object URLs at all, until `uninstall`. */
  const withdraw = (): void => put(undefined, undefined);
  return { made, revoked, create, uninstall, withdraw };
}

/** Every outbound verb a spy, so a test can say none of them was called. */
export function spies(): RendererCallbacks & Record<'emit' | 'hover' | 'reencodeRequest' | 'navigate', Mock> {
  return { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
}

/** One frame for the picture view: no rows of its own, the given hover, the host's box. */
export function stateOf(hover: readonly string[] | null = null, theme: Readonly<Record<string, string>> = {}, size = SIZE): RenderState {
  return { rows: [], encodings: {}, selection: emptySelection('cell'), hover, theme, size };
}

export interface Mounted {
  readonly el: HTMLElement;
  readonly bound: Extract<BindResult, { ok: true }>['view'];
  readonly callbacks: ReturnType<typeof spies>;
}

/** Bind the picture renderer into a fresh element, with the resources given (absent = none offered). */
export function mountPicture(picture: unknown, resources: Readonly<Record<string, RenderResource>> | undefined, heldVersion?: () => string | undefined): Mounted {
  const el = document.createElement('div');
  document.body.append(el);
  const callbacks = spies();
  const result = bindRenderer(imageRenderer({ picture: picture as typeof PICTURE & { type: 'png' }, ...(heldVersion !== undefined ? { heldVersion } : {}) }), el, {
    viewId: 'cell',
    callbacks,
    ...(resources !== undefined ? { resources } : {}),
  });
  if (!result.ok) throw new Error(result.gap.detail);
  return { el, bound: result.view, callbacks };
}

/** Build the dashboard from a def, open a session and its store, and mount the def's own picture with the dashboard's own bytes. */
export async function openPicture(def: DashboardDef) {
  return openBuilt(buildDashboard(def));
}

/** The same, over a dashboard already built (an async build whose carrier can move). */
export async function openBuilt(dashboard: ReturnType<typeof buildDashboard>) {
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const mount = (): Mounted => {
    const resource = dashboard.resource('micrograph');
    return mountPicture(dashboard.def.pictures![0], resource === undefined ? {} : { micrograph: resource }, () => store.getState().resources?.micrograph?.version);
  };
  return { dashboard, session, store, mount };
}

/** A dashboard whose resource is read by a carrier that answers each read with the next body — so a refresh moves it. */
export async function movingDashboard(bodies: readonly Uint8Array[]) {
  let reads = 0;
  const snapshot = (): Promise<ResourceSnapshot> => {
    const body = bodies[Math.min(reads, bodies.length - 1)]!;
    reads += 1;
    return Promise.resolve({ format: 'bytes', body, version: `v${reads}`, retrievedAt: `t${reads}` });
  };
  const carrier: SourceAdapter = {
    via: 'file',
    open: () => Promise.reject(new Error('this carrier holds no table')),
    openResource: () => Promise.resolve({ capabilities: { live: false, pushdown: false } as const, snapshot, close: () => Promise.resolve() }),
  };
  return buildDashboardAsync(pictureDef({ format: 'bytes', via: 'file', at: 'micrograph.png' }), { sources: [carrier] });
}
