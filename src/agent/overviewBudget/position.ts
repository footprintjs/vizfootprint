/**
 * The one way an overview reader names a position it issues
 * (`basis.readPosition`): "r-" and a random UUID. A UUID's text is always 36
 * characters, so every position is {@link POSITION_LENGTH} UTF-16 code units
 * long, and a longer `since` names no answer a port holds.
 */
const PREFIX = 'r-';
export const POSITION_LENGTH = PREFIX.length + 36;
export const newPosition = (): string => PREFIX + crypto.randomUUID();
