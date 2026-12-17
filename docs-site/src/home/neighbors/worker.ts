import { compare } from './benchmark.ts';
import type { Comparison } from './query.ts';

self.onmessage = (event: MessageEvent<Comparison>) => self.postMessage(compare(event.data));
