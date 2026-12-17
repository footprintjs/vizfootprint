import { Desk } from 'vizfootprint/studio/desk';
import { Make } from 'vizfootprint/studio/make';
import type { SessionStoryFigure } from 'vizfootprint/studio/story';

export { Desk, Make };
declare const figure: SessionStoryFigure;
figure.mount(document.body);
const move: Promise<string | void> = figure.seek({ key: 'sale-0', index: 0, sectionKey: 'sale', step: 0 });
// @ts-expect-error Each beat needs a step, even in one-step sections.
figure.seek({ key: 'sale-0', index: 0, sectionKey: 'sale' });
figure.dispose();
