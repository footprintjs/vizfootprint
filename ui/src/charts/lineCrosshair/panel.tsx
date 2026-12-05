import { createContext, useEffect, useId, useSyncExternalStore, type ReactNode } from 'react';
import type { CursorMember, LineCrosshair } from '../../adapter/lineCrosshair/controller.js';
import type { Reading } from '../../adapter/lineCrosshair/evidence.js';
import type { RenderState } from '../../contract/types.js';

interface Binding {
  readonly model: LineCrosshair;
  readonly owner: CursorMember;
  readonly x?: number;
}
export const CrosshairContext = createContext<Binding | null>(null);

function words(r: Reading) {
  switch (r.status) {
    case 'observed':
      return `${r.value} (${r.count} ${r.count === 1 ? 'row' : 'rows'})`;
    case 'no-observation':
      return 'no observation at this x';
    case 'missing-value':
      return 'value missing';
    case 'incomplete':
      return 'incomplete';
  }
}

export function CrosshairPanel({
  model,
  id,
  render,
  children,
}: {
  model: LineCrosshair;
  id: string;
  render: RenderState;
  children: ReactNode;
}) {
  const state = useSyncExternalStore(model.subscribe, model.getSnapshot, model.getSnapshot);
  const candidate = state.members.get(id);
  const member = candidate?.member;
  const current =
    member?.window.ok &&
    member.window.rows === render.rows &&
    candidate?.frame.x === render.frame?.x &&
    ['x', 'y', 'color'].every((k) => member.encodings[k] === render.encodings[k])
      ? candidate
      : undefined;
  const active = current && state.active?.rows.has(id) ? state.active : null;
  const source = current && model.canDrive(id);
  const output = useId();
  useEffect(
    () => () => {
      if (current && model.getSnapshot().members.get(id) === current) model.invalidate();
    },
    [model, current, id],
  );

  return (
    <CrosshairContext.Provider value={current ? { model, owner: current, x: active?.x } : null}>
      {children}
      {source && (
        <button
          type="button"
          aria-label={'Inspect x in ' + id}
          aria-keyshortcuts="ArrowLeft ArrowRight Home End Escape"
          aria-describedby={active?.owner === current ? output : undefined}
          onClick={() => model.keyboard(current, 'focus')}
          onFocus={() => model.keyboard(current, 'focus')}
          onBlur={() => model.clear(current, 'keyboard')}
          onKeyDown={(e) => {
            const key = e.key;
            if (key === 'Escape') model.clear(current, 'keyboard');
            else if (key === 'Home' || key === 'End' || key === 'ArrowLeft' || key === 'ArrowRight') {
              e.preventDefault();
              model.keyboard(current, key);
            }
          }}
        >
          Inspect x
        </button>
      )}
      {active?.owner === current && active && (
        <div
          id={output}
          aria-live={active.input === 'keyboard' ? 'polite' : 'off'}
          aria-atomic="true"
          className="vzf-line-crosshair-values"
        >
          <span>
            {current!.member.encodings.x} = {active.x}
            {current!.member.unit ? ` ${current!.member.unit}` : ''}
          </span>
          <ul>
            {[...active.rows].flatMap(([view, readings]) =>
              readings.map((r) => (
                <li key={JSON.stringify([view, r.series])}>
                  {view}
                  {r.series === undefined ? '' : ' / ' + r.series}
                  {' · '}
                  {state.members.get(view)!.member.encodings.y ?? 'value'}
                  {' · '}
                  {words(r)}
                </li>
              )),
            )}
          </ul>
        </div>
      )}
    </CrosshairContext.Provider>
  );
}
