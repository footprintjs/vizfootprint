import { useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from 'react';
import { railKeyTarget } from '../../time/railKeys.js';
import type { DataTimeProps, Period, periodScale } from './model.js';
import { startsDrag } from '../../primitives/takeDrag.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

type Scale = NonNullable<ReturnType<typeof periodScale>>;
type Pointer = PointerEvent<HTMLInputElement>;

export function usePeriodInput<P extends Period>(
  { periods, onPreview, onCommit }: DataTimeProps<P>, scale: Scale,
) {
  const ref = useRef<HTMLInputElement>(null);
  const pointer = useRef<number | null>(null);
  const restore = useRef(false);
  const end = useRef<(() => void) | null>(null);
  const [key, replace] = useState(0);
  const [draft, setDraft] = useState<{ scope: string; index: number } | null>(null);
  // The first render of a shorter or reordered list must already use its own stop.
  const preview = draft?.scope === scale.scope ? draft.index : null;

  function clear() {
    const notify = end.current;
    end.current = null;
    setDraft(null);
    notify?.();
  }

  function cancel() {
    if (pointer.current !== null) {
      // Native range drags can continue to emit input after Escape. Detach
      // this thumb so a late event cannot commit into a different dataset.
      pointer.current = null;
      replace(n => n + 1);
    }
    clear();
  }

  useIsomorphicLayoutEffect(() => {
    const win = ref.current?.ownerDocument.defaultView;
    win?.addEventListener('blur', cancel);
    return () => {
      win?.removeEventListener('blur', cancel);
      cancel();
    };
  }, [scale.scope]);

  useIsomorphicLayoutEffect(() => {
    if (restore.current) {
      restore.current = false;
      ref.current!.focus();
    }
  }, [key]);

  function move(index: number) {
    if (index === scale.at) return clear();
    if (index === preview) return;
    setDraft({ scope: scale.scope, index });
    end.current = () => onPreview?.(null);
    onPreview?.(periods[index]!);
  }

  function apply(index: number) {
    clear();
    if (index !== scale.at) onCommit(periods[index]!);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (scale.locked) return;
    const next = railKeyTarget(periods.length, preview ?? scale.at, event.key);
    if (event.altKey || event.ctrlKey || event.metaKey) {
      // A native range would move on a modified arrow and bypass confirmation.
      if (next !== null) event.preventDefault();
      return;
    }
    if (next === null && event.key !== 'Enter' && event.key !== 'Escape') return;
    if (event.key === 'Escape' && preview === null && pointer.current === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      restore.current = pointer.current !== null;
      cancel();
    } else if (pointer.current === null) {
      if (next !== null) move(next);
      else if (preview !== null) apply(preview);
    }
  }

  function onPointerDown(event: Pointer) {
    if (!startsDrag(event) || pointer.current !== null || scale.locked) return event.preventDefault();
    pointer.current = event.pointerId;
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    if (scale.locked) return;
    const index = event.currentTarget.valueAsNumber;
    if (!Number.isInteger(index) || periods[index] === undefined) return cancel();
    // Assistive technology can set a native slider directly.
    if (pointer.current === null) apply(index);
    else move(index);
  }

  function onPointerUp(event: Pointer) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    if (preview !== null && preview === event.currentTarget.valueAsNumber) apply(preview);
    else clear();
  }

  function interrupted(event: Pointer) {
    if (pointer.current === event.pointerId) cancel();
  }

  return { key, ref, preview, events: {
    onKeyDown, onChange, onPointerDown, onPointerUp, onBlur: cancel,
    onPointerCancel: interrupted, onLostPointerCapture: interrupted,
  } };
}
