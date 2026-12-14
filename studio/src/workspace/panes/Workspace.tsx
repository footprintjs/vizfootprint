import { useEffect, useId, useRef, useState } from 'react';
import { MIN_SPLIT_WIDTH, paneGeometry, Separator, useRoom } from './geometry.js';
import { SheetTabs } from './SheetTabs.js';
import { paneStyle } from './style.js';
import type { WorkspaceProps, WorkspaceSheet, WorkspaceSplit } from './types.js';

/** IDs are React keys and addresses for tools. Never substitute a different sheet. */
export function Workspace(props: WorkspaceProps) {
  const ids = props.sheets.map(sheet => sheet.id);
  if (!ids.length) return null;
  if (ids.some(id => !id.trim()) || new Set(ids).size !== ids.length) {
    throw new Error('Dashboard sheets need unique, nonempty IDs.');
  }
  const selected = ids.indexOf(props.activeId);
  if (selected < 0) throw new Error('The active sheet must be in the workspace.');
  return <SheetArea {...props} selected={selected} />;
}

function SheetArea({
  sheets, selected, activeId, onActivate, renderSheet, allowSplit = true, initialSplitId,
  split, onSplitChange, tools, sidebar, className = '', style,
}: WorkspaceProps & { selected: number }) {
  const prefix = useId();
  const { ref, width } = useRoom();
  const [local, setLocal] = useState<WorkspaceSplit | null>(() =>
    initialSplitId ? { left: activeId, right: initialSplitId, percent: 50 } : null);
  const pair = split === undefined ? local : split;
  const valid = pair && pair.left !== pair.right &&
    (pair.left === activeId || pair.right === activeId) &&
    sheets.some(s => s.id === pair.left) && sheets.some(s => s.id === pair.right);
  // Do not resurrect the previous orientation after removing and reopening a sheet.
  useEffect(() => {
    if (local && !valid) setLocal(null);
  }, [local, valid]);
  const canSplit = allowSplit && width >= MIN_SPLIT_WIDTH && sheets.length > 1;
  const shown = canSplit && valid ? pair : null;
  const geometry = shown && paneGeometry(width, shown.percent);

  function change(next: WorkspaceSplit | null) {
    if (split === undefined) setLocal(next);
    onSplitChange?.(next);
  }
  function activate(id: string) {
    if (id === activeId) return;
    // Keep the split assignment even when the container temporarily shows a single pane.
    if (allowSplit && valid && id !== pair.left && id !== pair.right) {
      const side = activeId === pair.left ? 'left' : 'right';
      change({ ...pair, [side]: id });
    }
    onActivate(id);
  }

  return (
    <div data-vzf="workspace" className={`vzf vzfw ${className}`} style={style}>
      <style>{paneStyle}</style>
      <div className="vzfw-bar">
        <SheetTabs sheets={sheets} selected={selected} prefix={prefix} activate={activate} />
        {canSplit && (
          <button type="button" data-vzf="split-control" className="vzfw-switch" aria-pressed={!!shown}
            onClick={() => change(shown ? null : {
              left: activeId, right: sheets[(selected + 1) % sheets.length]!.id, percent: 50,
            })}>
            {shown ? 'Close split' : 'Split view'}
          </button>
        )}
        {tools}
      </div>
      <div className="vzfw-body">
        <div ref={ref} className={shown ? 'vzfw-panes vzfw-split' : 'vzfw-panes'}
          style={{ gridTemplateColumns: geometry?.columns ?? 'minmax(0,1fr)' }}>
          {sheets.map((sheet, index) => (
            <Pane key={sheet.id} sheet={sheet} index={index} prefix={prefix}
              active={activeId === sheet.id} split={shown} render={renderSheet} activate={activate} />
          ))}
          {shown && geometry && (
            <Separator geometry={geometry} resize={percent => change({ ...shown, percent })}
              controls={`${prefix}-pane-${sheets.findIndex(s => s.id === shown.left)}`} />
          )}
        </div>
        {sidebar != null && <div className="vzfw-side">{sidebar}</div>}
      </div>
    </div>
  );
}

/** The panel anchors exist for aria-controls before the first visit. */
function Pane({ sheet, index, prefix, active, split, render, activate }: {
  sheet: WorkspaceSheet; index: number; prefix: string; active: boolean; split: WorkspaceSplit | null;
  render: WorkspaceProps['renderSheet']; activate: (id: string) => void;
}) {
  const visible = active || sheet.id === split?.left || sheet.id === split?.right;
  const [visited, setVisited] = useState(visible);
  useEffect(() => { if (visible) setVisited(true); }, [visible]);
  // An activation gesture must not also submit a control under the pointer.
  const activationPress = useRef(false);
  return (
    <div className="vzfw-pane" id={`${prefix}-pane-${index}`} data-sheet-id={sheet.id}
      role={visible && !active ? 'region' : 'tabpanel'} aria-labelledby={`${prefix}-tab-${index}`}
      tabIndex={0} hidden={!visible}
      onFocusCapture={() => { if (visible) activate(sheet.id); }}
      onPointerDownCapture={event => {
        activationPress.current = !active;
        if (active) return;
        event.stopPropagation();
        event.preventDefault();
        if (!visible) return;
        const pane = event.currentTarget;
        // Moving focus also activates the pane. If focus was already here
        // after a controlled change there is no focus event to rely on.
        if (pane.ownerDocument.activeElement === pane) activate(sheet.id);
        else pane.focus({ preventScroll: true });
      }}
      onClickCapture={event => {
        if (!active || (activationPress.current && event.detail > 0)) {
          event.preventDefault();
          event.stopPropagation();
        }
        activationPress.current = false;
      }}
      style={{ gridColumn: split && sheet.id === split.right ? 3 : 1, gridRow: 1 }}>
      {split && visible && <div className="vzfw-label" aria-hidden="true">{sheet.label}</div>}
      <div className="vzfw-content">{(visited || visible) && render(sheet.id, active, visible)}</div>
    </div>
  );
}
