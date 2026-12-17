// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createDashboardContext } from 'vizfootprint/ui/context';
import { createWorkspaceAssistant } from './index.js';

function fixture() {
  const roles = { access: () => 'grant' as string | null, picture: () => '1' as string | null };
  const workspace = createWorkspaceAssistant();
  const bind = (id: string) => workspace.bind(id, createDashboardContext(), {
    charts: [], scope: () => roles.access(), revision: () => roles.picture(),
  });
  workspace.activate('map');
  const sheet = bind('map');
  return { roles, bind, sheet, workspace };
}

it('tracks one live binding per sheet, with activation before or after registration', () => {
  const { bind, sheet, workspace } = fixture();
  expect(() => bind('map')).toThrow('already bound');
  expect(() => bind('  ')).toThrow('unavailable');
  expect(() => workspace.activate(false as never)).toThrow('unavailable');
  const other = bind('trend');
  expect(() => other.prepare()).toThrow('unavailable');
  expect(workspace.lease('trend')).toBeNull();
  expect(workspace.lease('new')).toBeNull();
  workspace.reset('new');
  const live = sheet.prepare();
  workspace.activate('map');
  const action = vi.fn();
  expect(live.commit(action)).toBe(true);
  expect(action).toHaveBeenCalledOnce();
  workspace.activate(null);
  expect(live.signal.aborted).toBe(true);
  expect(workspace.lease('map')).toBeNull();
  workspace.activate('trend');
  const next = other.prepare();
  workspace.dispose();
  expect(next.signal.aborted).toBe(true);
  expect(() => workspace.activate('map')).toThrow('unavailable');
  expect(() => bind('trend')).toThrow('unavailable');
});

it('aborts independent proposals before dispatch and blocks late delivery on A → B → A', async () => {
  const { workspace, sheet } = fixture();
  const waiting = workspace.lease('map')!;
  const pending = sheet.prepare();
  const effect = vi.fn();
  const deliver = Promise.resolve().then(() => pending.commit(effect));
  workspace.activate('trend');
  workspace.activate('map');
  expect(waiting.signal.aborted).toBe(true);
  expect(waiting.commit(effect)).toBe(false);
  expect(await deliver).toBe(false);
  expect(effect).not.toHaveBeenCalled();
  expect(workspace.lease('map')?.commit(effect)).toBe(true);
});

it('abandons old approvals on replacement, even with identical sheet, revision and permission IDs', () => {
  const { workspace, bind, sheet } = fixture();
  const old = workspace.lease('map')!;
  sheet.dispose();
  expect(workspace.lease('map')).toBeNull();
  const replacement = bind('map');
  sheet.dispose();
  expect(old.signal.aborted).toBe(true);
  expect(old.current()).toBe(false);
  expect(() => sheet.prepare()).toThrow('unavailable');
  const pending = replacement.prepare();
  const lease = workspace.lease('map')!;
  workspace.reset('map');
  expect(lease.signal.aborted).toBe(true);
  expect(pending.signal.aborted).toBe(true);
  expect(replacement.prepare().current()).toBe(true);
});

it('latches the observed loss of either authority, including an exception from the host', () => {
  const { roles, workspace, sheet } = fixture();
  const turn = sheet.prepare();
  const held = workspace.lease('map')!;
  roles.access = () => { throw Error('No access'); };
  expect(held.current()).toBe(false);
  roles.access = () => 'grant';
  expect(held.current()).toBe(false);
  expect(turn.current()).toBe(false);
  const next = workspace.lease('map')!;
  roles.picture = () => null;
  expect(next.current()).toBe(false);
  expect(workspace.lease('map')).toBeNull();
  roles.picture = () => '1';
  expect(next.current()).toBe(false);
  roles.access = () => '';
  expect(() => sheet.prepare()).toThrow('unavailable');
  expect(workspace.lease('map')).toBeNull();
});

it('checks current authority again after a host callback switches away and back', () => {
  const { roles, workspace } = fixture();
  const held = workspace.lease('map')!;
  roles.access = () => {
    workspace.activate(null);
    workspace.activate('map');
    return 'grant';
  };
  expect(held.current()).toBe(false);
  expect(workspace.lease('map')).toBeNull();
});

it('withholds a proposal when the picture changes or its reader fails', () => {
  const workspace = createWorkspaceAssistant();
  workspace.activate('map');
  const context = createDashboardContext();
  const view = { read: context.read };
  workspace.bind('map', { ...context, read: () => view.read() }, {
    charts: [], revision: () => '1', scope: () => 'viewer',
  });
  const held = workspace.lease('map')!;
  const also = workspace.lease('map')!;
  view.read = () => ({ ...context.read() });
  expect(held.current()).toBe(false);
  view.read = () => { throw Error('View gone'); };
  expect(also.current()).toBe(false);
  expect(workspace.lease('map')).toBeNull();
});

it('refuses a second live registration over the same dashboard descriptions', () => {
  const workspace = createWorkspaceAssistant();
  const context = createDashboardContext();
  const options = { charts: [], scope: () => 'grant', revision: () => '1' };
  const first = workspace.bind('a', context, options);
  expect(() => workspace.bind('b', context, options)).toThrow('Dashboard already bound');
  first.dispose();
  workspace.bind('b', context, options).dispose();
});

it('retires external proposals on description replacement, including an invalid replacement', () => {
  const { workspace, sheet } = fixture();
  sheet.reconfigure({ describeOnly: ['weekly'] });
  const offer = workspace.lease('map')!;
  const turn = sheet.prepare();
  sheet.reconfigure({ describeOnly: [] });
  expect(offer.commit(vi.fn())).toBe(false);
  expect(turn.signal.aborted).toBe(true);
  const next = workspace.lease('map')!;
  expect(next.current()).toBe(true);
  expect(() => sheet.reconfigure({ describeOnly: [''] })).toThrow('Invalid description grant');
  expect(next.signal.aborted).toBe(true);
  expect(next.current()).toBe(false);
  const held = workspace.lease('map')!;
  const effect = vi.fn();
  sheet.reconfigure({
    get describeOnly() {
      held.commit(effect);
      return ['weekly'];
    },
  });
  expect(effect).not.toHaveBeenCalled();
  expect(sheet.prepare().current()).toBe(true);
  workspace.dispose();
});

it('retires external proposals on a chart replacement or effective visibility change only', () => {
  const workspace = createWorkspaceAssistant();
  workspace.activate('map');
  const sheet = workspace.bind('map', createDashboardContext(), {
    charts: [{ viewId: 'areas', field: 'state', title: 'Cases', unit: 'cases' }],
    scope: () => 'grant', revision: () => 'same',
  });
  const active = workspace.lease('map')!;
  sheet.resume('areas');
  expect(active.current()).toBe(true);
  sheet.suspend('areas');
  expect(active.signal.aborted).toBe(true);
  const hidden = workspace.lease('map')!;
  sheet.suspend('areas');
  expect(hidden.current()).toBe(true);
  sheet.resume('areas');
  expect(hidden.current()).toBe(false);
  const resumed = workspace.lease('map')!;
  const before = sheet.marks('areas');
  expect(sheet.rebind('areas')).not.toBe(before);
  expect(resumed.signal.aborted).toBe(true);
  expect(workspace.lease('map')!.current()).toBe(true);
  workspace.dispose();
});
