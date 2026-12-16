import { createElement, useMemo, useRef, type ReactElement } from 'react';
import type { RecordKey, RecordRef } from '../compose/links/types.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

interface Identity {
  readonly owner: object;
  readonly view: string;
  readonly key: RecordKey;
}
const identities = new WeakMap<RecordRef, Identity>();

/** A fresh callback from links.bind can represent the same record on the next
 * render. Keep the relation private and allow duplicate bindings to coexist. */
export function linkedRef(identity: Identity, ref: RecordRef): RecordRef {
  identities.set(ref, identity);
  return ref;
}

type Reader = (node: Element | null) => void;
interface Mark {
  readonly read?: Reader;
  readonly preview?: RecordRef;
  readonly value?: number;
  readonly band?: boolean;
  readonly draw: (ref?: Reader) => ReactElement;
}

/** No wrapper or per-mark hook on a normal chart. */
export function observeRecord(mark: Mark, key?: string) {
  return mark.preview
    ? createElement(LinkedMark, { ...mark, preview: mark.preview, key })
    : mark.draw(mark.read);
}

/** Measurement reads refresh with each committed frame. Keep a preview on
 * an unchanged mark when its host displays a new hover in React state. */
function LinkedMark({ read, preview, value, band, draw }: Mark & { preview: RecordRef }) {
  const id = identities.get(preview);
  const element = useRef<Element | null>(null);
  const attach = useMemo(() => (node: Element | null) => {
    element.current = node;
    // A bar's group also includes its hit column, value and category label.
    preview(node, band && node ? node.parentElement! : undefined);
  }, [id?.owner ?? preview, id?.view, id?.key, value, band, !!read]);

  useIsomorphicLayoutEffect(() => {
    if (!read) return;
    read(element.current);
    return () => read(null);
  });
  return draw(attach);
}
