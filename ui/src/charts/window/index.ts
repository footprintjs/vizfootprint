/** A chart's window: read onto an axis, drawn clipped, said on screen with a reset, and set by a person's gestures (`./README.md`). */
export { windowSpan, windowRefusal, isWindowed, windowShownWords, windowWordsNow, WINDOW_WAITING_WORDS, type ChartWindow, type WindowAxisKind, type ShownChannel, type WindowShown } from './chartWindow.js';
export { WindowNote, type WindowNoteProps } from './WindowNote.js';
export { WindowClip, type WindowClipProps } from './WindowClip.js';
export { gestureSpan, sameSpan, MIN_WINDOW_SHARE, SPAN_TOLERANCE, type Span, type SpanMove } from './gestureSpan.js';
export { useWindowGestures, zoomable, WINDOW_SETTLE_MS, type GestureChannel, type PlotBox, type WindowChannelName, type WindowGestureOptions, type WindowGestures } from './useWindowGestures.js';
export { WindowKeys, windowKeysHelp, type WindowKeysProps } from './WindowKeys.js';
export { canZoomDays, canZoomInstants, instantBounds } from './instantWindow.js';
