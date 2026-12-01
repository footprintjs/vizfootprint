const MAX_BYTES = 65_536;
const MAX_POINTERS = 1_024;
const encoder = new TextEncoder();

export const POINTER_LIMIT = Symbol('PERSON_TEXT_LIMIT');

/** Count RFC 6901 pointers as a compact JSON array before assembling each pointer. */
export function pointerList() {
  const values: string[] = [];
  const path: string[] = [];
  let pathBytes = 0;
  let listBytes = 2;

  return {
    values,
    at<T>(key: string, visit: () => T): T {
      const segment = '/' + key.replaceAll('~', '~0').replaceAll('/', '~1');
      const segmentBytes = encoder.encode(JSON.stringify(segment)).byteLength - 2;
      path.push(segment);
      pathBytes += segmentBytes;
      // The visitor aborts the entire check on failure. No further path operation follows a throw.
      const result = visit();
      pathBytes -= segmentBytes;
      path.pop();
      return result;
    },
    mark(): void {
      const nextBytes = listBytes + pathBytes + 2 + (values.length === 0 ? 0 : 1);
      if (values.length === MAX_POINTERS || nextBytes > MAX_BYTES) throw POINTER_LIMIT;
      listBytes = nextBytes;
      values.push(path.join(''));
    },
  };
}
