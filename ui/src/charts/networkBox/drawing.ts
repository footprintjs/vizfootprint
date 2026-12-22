/** WHERE EVERYTHING IN A BOX STANDS, as plain data: its texts, cut to the room the size gives them. */
import { isolate } from 'vizfootprint/def';
import { columnsOf, linesToWidth } from '../../primitives/scales.js';
import { BOX, LETTER, type BoxSize } from './size.js';
import type { BoxTexts, Tone } from './texts.js';

/** One line of text. `x` and `y` are where its baseline starts, from the top left corner of the box. */
export interface DrawnLine {
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface BoxDrawing {
  readonly name: DrawnLine;
  readonly subtitle: readonly DrawnLine[];
  readonly status?: DrawnLine;
  /** The middle of the sign before the status. */
  readonly sign?: { readonly tone: Tone; readonly x: number; readonly y: number };
  readonly badge?: DrawnLine & { readonly pill: { readonly x: number; readonly y: number; readonly width: number; readonly height: number } };
}

/** Pixels at text scale 1. */
const SIGN = { width: 11, gap: 5 };
const PILL = { padX: 5, height: 14, gap: 6 };
/** From a baseline up to the middle of its letters, for a font 1 px high. */
const MIDDLE = 0.35;

/**
 * A NUMBER, as people write one in any script: a sign, digits with a separator or a raised sign between them, an
 * exponent, and direction marks anywhere inside. A plain space separates only before a group of three digits. The head
 * of a number reads as a smaller number, so one is drawn whole or not at all. A minus between two digits is no sign:
 * it stays with the number before it, so the second number of a range never starts a line as a negative one.
 */
const MARKS = '[\\u061C\\u200E\\u200F\\u202A-\\u202E]*';
const DIGIT = '\\p{N}\\p{M}*';
const NUMBER = new RegExp(
  `(?:[-+−–⁻⁺]${MARKS})?(?:[.,٫．，]${MARKS})?${DIGIT}`
  + `(?:${MARKS}(?:(?:[.,٫٬．，'’⁻⁺\\u00A0\\u202F]| (?=\\p{N}{3}(?!\\p{N})))${MARKS})?${DIGIT})*`
  + `(?:${MARKS}[eE]${MARKS}(?:[-+−]${MARKS})?(?:${DIGIT})+)?`
  + `(?:${MARKS}[-−–](?=${MARKS}\\p{N}))?`,
  'gu',
);

export function boxDrawing(texts: BoxTexts, size: BoxSize): BoxDrawing {
  const { textScale: k, rows } = size;
  const small = BOX.small.font;
  const letter = (font: number): number => font * LETTER * k;
  /** The lines of a text in small letters. */
  const write = (text: string, room: number, most: number): readonly string[] => linesToWidth(text, room, letter(small), most, NUMBER).lines;
  const one = (text: string, room: number): string => write(text, room, 1).join('');
  // each line keeps the direction of its own words, and the dots of a cut stand at its end
  const line = (text: string, x: number, y: number): DrawnLine => ({ text: isolate(text), x, y });
  const left = BOX.padX * k;
  const right = size.width - left;
  const room = right - left;

  let nameRoom = room;
  let badge: BoxDrawing['badge'];
  if (texts.badge !== undefined) {
    const padding = 2 * PILL.padX * k;
    const text = one(texts.badge, room / 2 - padding); // never more than half, so the name keeps its room
    const written = columnsOf(text) * letter(small);
    const width = Math.max(PILL.height * k, written + padding);
    const pill = { x: right - width, y: rows.name - BOX.name.font * MIDDLE * k - (PILL.height * k) / 2, width, height: PILL.height * k };
    badge = { ...line(text, pill.x + (width - written) / 2, pill.y + pill.height / 2 + small * MIDDLE * k), pill };
    nameRoom -= width + PILL.gap * k;
  }

  let status: Pick<BoxDrawing, 'status' | 'sign'> = {};
  if (rows.status !== undefined && texts.status !== undefined) {
    const { tone } = texts;
    const before = tone ? (SIGN.width + SIGN.gap) * k : 0;
    status = {
      ...(tone && { sign: { tone, x: left + (SIGN.width / 2) * k, y: rows.status - small * MIDDLE * k } }),
      status: line(one(texts.status, room - before), left + before, rows.status),
    };
  }

  const subtitle = rows.subtitle && texts.subtitle !== undefined ? write(texts.subtitle, room, rows.subtitle.length) : [];
  return {
    name: line(linesToWidth(texts.name, nameRoom, letter(BOX.name.font), 1).lines.join(''), left, rows.name),
    subtitle: subtitle.map((text, i) => line(text, left, rows.subtitle![i]!)),
    ...status,
    ...(badge && { badge }),
  };
}
