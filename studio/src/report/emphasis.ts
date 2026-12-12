import { createContext, useContext, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

type Target = { section: string; index: number };
type Channel = 'pointer' | 'focus';

/** One temporary highlight per report. Only the previous and next sections need to repaint. */
export function createEmphasis() {
  const targets: Record<Channel, Target | undefined> = { pointer: undefined, focus: undefined };
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    active(section: string) {
      const target = targets.pointer ?? targets.focus;
      return target?.section === section ? target.index : null;
    },
    dismiss() {
      targets.focus = targets.pointer = undefined;
      listeners.forEach(notify => notify());
    },
    set(channel: Channel, target: Target) {
      targets[channel] = target;
      listeners.forEach(notify => notify());
    },
    clear(channel: Channel, section: string, index?: number) {
      const target = targets[channel];
      if (target?.section !== section || (index !== undefined && target.index !== index)) return;
      targets[channel] = undefined;
      listeners.forEach(notify => notify());
    },
  };
}

export const ReportEmphasis = createContext<ReturnType<typeof createEmphasis> | null>(null);

export function useEmphasis() {
  const report = useContext(ReportEmphasis);
  const [store] = useState(() => report ?? createEmphasis());
  const section = useId();
  const snapshot = () => store.active(section);
  const active = useSyncExternalStore(store.subscribe, snapshot, snapshot);
  const activeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const owner = activeButton.current?.ownerDocument;
    if (!owner) return;
    // Hover leaves focus on the page. A focused control elsewhere owns its
    // own Escape, including in another report or a host dialog.
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && owner.activeElement === owner.body &&
          (event.target === owner.body || event.target === owner)) store.dismiss();
    };
    owner.addEventListener('keydown', escape);
    return () => owner.removeEventListener('keydown', escape);
  }, [active, store]);
  useEffect(() => () => {
    store.clear('focus', section);
    store.clear('pointer', section);
  }, [section, store]);
  return {
    active, activeButton,
    dismiss: store.dismiss,
    enter: (channel: Channel, index: number) => store.set(channel, { section, index }),
    leave: (channel: Channel, index: number) => store.clear(channel, section, index),
  };
}
