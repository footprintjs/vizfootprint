import type { StoryFigure, StoryFigureBeat } from 'storydeck';
import type { SessionStoryFigure, StoryFigureNow } from 'vizfootprint-studio/story';

// Only this check needs the upstream declarations. Studio's own users can use NodeNext.
declare const figure: SessionStoryFigure;
declare const peer: StoryFigure;
const toPeer: StoryFigure = figure;
const fromPeer: Pick<SessionStoryFigure, 'mount' | 'seek' | 'dispose'> = peer;
declare const beat: StoryFigureBeat;
declare const published: NonNullable<StoryFigureNow['beat']>;
const inBeat: Parameters<SessionStoryFigure['seek']>[0] = beat;
const outBeat: StoryFigureBeat = published;
