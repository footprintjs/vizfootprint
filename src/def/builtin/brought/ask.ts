/**
 * Ask a kind that a page brought one of its questions. The answer is the page's own code at work, so what it throws comes out as a
 * sentence that names the kind and the question, and so does an answer that comes later: everybody who asks goes on with it at once.
 */
export function ask<T>(kind: string, question: string, answer: () => T): T {
  const cannot = (why: string, cause?: unknown): Error => new Error(`the kind "${kind}" could not answer \`${question}\`: ${why}`, { cause });
  let said: T;
  try {
    said = answer();
  } catch (error) {
    throw cannot(textOf(error), error);
  }
  if (!(said instanceof Promise)) return said;
  said.catch(() => undefined); // the sentence below is the answer, whatever comes later
  throw cannot('it answers later, with a promise, and it is asked at once');
}

/** What was thrown, as text. Anything can be thrown, also something that has none. */
function textOf(thrown: unknown): string {
  try {
    return String(thrown);
  } catch {
    return 'it threw something that has no text';
  }
}
