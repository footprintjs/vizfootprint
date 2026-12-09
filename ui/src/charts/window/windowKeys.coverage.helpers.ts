/**
 * A chart's markup without the window's keyboard control (`.vzf-window-keys-group`, the one tab stop a
 * line or a scatter that can record a window draws over its plot since a person's zoom). The markup pins
 * captured before that control compare everything else with it removed; the control's own markup has a
 * pin of its own (`./windowGestures.test.tsx`, "the keyboard control"), so nothing drawn is outside every pin.
 */
export function withoutWindowKeys<E extends Element>(el: E): E {
  const copy = el.cloneNode(true) as E;
  for (const keys of [...copy.querySelectorAll('.vzf-window-keys-group')]) keys.remove();
  return copy;
}
