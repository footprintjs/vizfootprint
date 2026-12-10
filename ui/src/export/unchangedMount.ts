/** Track changes from this point in the life of the mount. Mutation records can be delivered on
 * the next microtask or still be waiting when the caller checks synchronously. */
export function observeMount(element: Element) {
  const view = element.ownerDocument.defaultView;
  if (!view || !element.isConnected) throw new Error('Chart export requires one mounted SVG plot in the supplied view.');
  let changed = false;
  const observer = new view.MutationObserver(() => { changed = true; });
  observer.observe(element, { subtree: true, childList: true, characterData: true, attributes: true });
  return {
    assertUnchanged() {
      if (observer.takeRecords().length > 0) changed = true;
      if (changed || !element.isConnected) throw new Error('The chart changed during export. Export the completed paint again.');
    },
    disconnect() { observer.disconnect(); },
  };
}
