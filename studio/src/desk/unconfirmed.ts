/**
 * What the notice line says when the door of a write threw. The act may be on the record by then, so `act` says
 * what may not have happened, never that it did not. The rest is what a session view says of an answer that was lost.
 */
export const unconfirmed = (act: string, error: unknown): string =>
  `${act}: ${error instanceof Error ? error.message : String(error)} — it is not known whether this was recorded, so check before trying again`;
