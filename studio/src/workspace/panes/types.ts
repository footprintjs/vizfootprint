import type { CSSProperties, ReactNode } from 'react';

export interface WorkspaceSheet {
  /** Stable within this workspace. Changing an ID discards that mounted sheet. */
  readonly id: string;
  readonly label: string;
}

/** Physical order stays fixed when the active sheet changes sides. */
export interface WorkspaceSplit {
  readonly left: string;
  readonly right: string;
  /** Left pane's share of the width available to the two dashboards. */
  readonly percent: number;
}

export interface WorkspaceProps {
  /** Only sheets the current viewer can open. Order here is the tab order. */
  readonly sheets: readonly WorkspaceSheet[];
  readonly activeId: string;
  readonly onActivate: (sheetId: string) => void;
  /**
   * Render a component owning a distinct dashboard per ID. A previously
   * visited sheet stays mounted. Stop polling when hidden and enable agent
   * actions only when active, even if two sheets are visible.
   */
  readonly renderSheet: (sheetId: string, active: boolean, visible: boolean) => ReactNode;
  readonly allowSplit?: boolean;
  /** Open a second pane on first mount, if there is room. */
  readonly initialSplitId?: string;
  /** Supply both split and onSplitChange to control and persist the two-pane layout. */
  readonly split?: WorkspaceSplit | null;
  readonly onSplitChange?: (split: WorkspaceSplit | null) => void;
  /** Compact actions next to the tab strip. */
  readonly tools?: ReactNode;
  /** A shared panel beside the dashboards, or below them in a narrow workspace. */
  readonly sidebar?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
}
