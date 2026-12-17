// show
import { lazy } from 'react';

export const loadBar = () => import('vizfootprint/ui/bar');
export const Bar = lazy(loadBar);
export const loadReport = () => import('vizfootprint/studio/report');
// end
