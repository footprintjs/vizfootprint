import type { WorkspaceSheet } from './types.js';

interface TabsProps {
  sheets: readonly WorkspaceSheet[];
  prefix: string;
  selected: number;
  activate: (id: string) => void;
}

export function SheetTabs({ sheets, prefix, selected, activate }: TabsProps) {
  return (
    <div role="tablist" aria-label="Dashboard sheets" className="vzfw-tabs">
      {sheets.map(({ id, label }, index) => (
        <button key={id} type="button" role="tab" id={`${prefix}-tab-${index}`}
          aria-controls={`${prefix}-pane-${index}`} aria-selected={index === selected}
          tabIndex={index === selected ? 0 : -1} onClick={event => {
            event.currentTarget.focus();
            activate(id);
          }}
          onKeyDown={event => {
            const count = sheets.length;
            const next = new Map([
              ['ArrowRight', (index + 1) % count], ['ArrowLeft', (index + count - 1) % count],
              ['Home', 0], ['End', count - 1],
            ]).get(event.key);
            if (next === undefined) return;
            event.preventDefault();
            const tabs = event.currentTarget.parentElement!.children;
            (tabs[next] as HTMLButtonElement).focus();
            activate(sheets[next]!.id);
          }}>
          {label}
        </button>
      ))}
    </div>
  );
}
