/**
 * THE GESTURE TOOLS ON THE MENU — what a person does with one gesture, offered
 * to an agent only when the host asks (`VizToolsOptions.gestures`). Every text
 * here is an authored constant: runtime content rides results only.
 */
import type { VizTool } from '../port.js';
import { OPTIONAL_INTENT } from '../toolMenu/schemas.js';

/** The gesture tools, by the bare name the menu lists them under. */
export type VizGestureTool = 'step' | 'clear_all' | 'rows' | 'open' | 'hover';

/** Every gesture tool, in the order the menu lists them, whatever order a host names them in. */
export const GESTURE_TOOLS: readonly VizGestureTool[] = ['step', 'clear_all', 'rows', 'open', 'hover'];

/** The most rows one `rows` call answers, and the number it answers when it names none. */
export const ROWS_LIMIT = 50;
export const ROWS_DEFAULT_LIMIT = 10;
/** The most characters of one text cell a `rows` answer carries; a longer text is cut and counted under `cut`. */
export const ROWS_CELL_CHARACTERS = 200;

const STEP: VizTool = {
  name: 'step',
  description:
    'Move the cursor through the history, as a person does with the back and forward buttons: to "back" (the commit before ' +
    'this one), "forward" (the next one on this path) or a commit id. Nothing is undone or deleted: the cursor moves and ' +
    'the dashboard shows that moment. The answer says where the cursor is now and which step back and forward remain.',
  inputSchema: {
    type: 'object',
    properties: {
      to: { type: 'string', description: '"back", "forward", or the id of a commit to move the cursor to.' },
    },
    required: ['to'],
    additionalProperties: false,
  },
};

const CLEAR_ALL: VizTool = {
  name: 'clear_all',
  description:
    'Clear every selection in force as one act: one commit names each selection it cleared, and one step back has ' +
    'them all back. The answer lists what was cleared; nothing in force answers ok with an empty list. If the session ' +
    'moved since this call read it, nothing is cleared (POSITION_MOVED).',
  inputSchema: { type: 'object', properties: { ...OPTIONAL_INTENT }, additionalProperties: false },
};

const ROWS: VizTool = {
  name: 'rows',
  description:
    'Read the rows a view holds under the selections that reach it (or a whole table, under every selection in force). ' +
    `A read: nothing lands. At most ${ROWS_LIMIT} rows per call (default ${ROWS_DEFAULT_LIMIT}); page with offset. The answer ` +
    'says rows, shown and of, and lists under the selections the rows were read under, so a narrowed or cut list never ' +
    'reads as the whole; a text cell longer than ' +
    `${ROWS_CELL_CHARACTERS} characters is cut and counted under cut.`,
  inputSchema: {
    type: 'object',
    properties: {
      viewId: { type: 'string', description: 'The view whose rows to read. Give viewId or table, not both.' },
      table: { type: 'string', description: 'A table to read under every selection in force. Give viewId or table, not both.' },
      sort: {
        type: 'object',
        description: 'Optional order: { field, order: "asc" | "desc" }.',
        properties: { field: { type: 'string' }, order: { type: 'string', enum: ['asc', 'desc'] } },
        required: ['field', 'order'],
        additionalProperties: false,
      },
      limit: { type: 'integer', minimum: 1, maximum: ROWS_LIMIT, description: `How many rows, 1 to ${ROWS_LIMIT}. Default ${ROWS_DEFAULT_LIMIT}.` },
      offset: { type: 'integer', minimum: 0, description: 'How many rows to skip first. Default 0.' },
    },
    additionalProperties: false,
  },
};

const OPEN: VizTool = {
  name: 'open',
  description:
    'Bring a declared view to the front of the dashboard: the arrangement becomes "focus" with that view in front, landed ' +
    'as layout notes (one group of commits, like any arrangement a person makes). Selects and filters nothing.',
  inputSchema: {
    type: 'object',
    properties: { viewId: { type: 'string', description: 'The view to bring to the front.' }, ...OPTIONAL_INTENT },
    required: ['viewId'],
    additionalProperties: false,
  },
};

const HOVER: VizTool = {
  name: 'hover',
  description:
    'Count the rows of one mark (field and value), of a whole column (field, no value) or of the whole view (viewId ' +
    'alone), and point at it, so the person sees what you are looking at. Use it to count, and while you read or answer ' +
    'about a column or a chart. A read: nothing lands, is selected or is filtered. The answer counts the view\'s rows ' +
    'under the selections that reach it (of) and the rows the look holds (rows): the rows of that mark, the rows that ' +
    'hold a value in that column, or all of them for the view. viewId null ends the pointing.',
  inputSchema: {
    type: 'object',
    properties: {
      viewId: { type: ['string', 'null'], description: 'The view to point at; null ends the pointing.' },
      field: { type: 'string', description: 'A column of the view\'s table. Alone: point at the whole column. With value: a field the view shows on one of its channels.' },
      value: { type: ['string', 'number', 'boolean'], description: 'The value whose mark to point at: a text, a number, true or false. Leave it out to point at the whole column.' },
    },
    required: ['viewId'],
    additionalProperties: false,
  },
};

const DESCRIPTORS: Readonly<Record<VizGestureTool, VizTool>> = { step: STEP, clear_all: CLEAR_ALL, rows: ROWS, open: OPEN, hover: HOVER };

/** `rows` where `hover` is on the menu too: an agent that wants a number need not read every row for it. */
const ROWS_BESIDE_HOVER: VizTool = { ...ROWS, description: `${ROWS.description} To count the rows of one mark, call hover: one call, and no rows to read.` };

/** The descriptors of the gesture tools a host asked for, in the menu's order; a name that is not one is refused. */
export function gestureDescriptors(asked: readonly VizGestureTool[] | undefined): readonly VizTool[] {
  if (asked === undefined) return [];
  if (!Array.isArray(asked)) throw new TypeError('gestures must be a list of tool names: ' + GESTURE_TOOLS.join(', '));
  for (const [i, name] of asked.entries()) {
    if (asked.indexOf(name) !== i) throw new TypeError(`gestures names ${JSON.stringify(String(name))} twice — name each gesture tool once`);
    if (!(GESTURE_TOOLS as readonly unknown[]).includes(name)) {
      throw new TypeError(`gestures names ${JSON.stringify(String(name))}, which is not a gesture tool — the gesture tools are ${GESTURE_TOOLS.join(', ')}`);
    }
  }
  const tools = asked.includes('hover') ? { ...DESCRIPTORS, rows: ROWS_BESIDE_HOVER } : DESCRIPTORS;
  return GESTURE_TOOLS.filter((name) => asked.includes(name)).map((name) => tools[name]);
}
