import { decide } from 'footprintjs';

export interface WalkProjectionRun { authorized: boolean }

export function chooseProjection(scope: WalkProjectionRun) {
  return decide(scope, [{
    when: { authorized: { eq: true } }, then: 'project', label: 'The host admitted this exact walk read',
  }], 'refuse');
}
