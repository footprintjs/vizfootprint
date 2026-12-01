import { decide } from 'footprintjs';

export interface PublicationFacts {
  readonly checkpointMatches: boolean;
  readonly readerMatches: boolean;
}

export interface PublicationScope extends PublicationFacts {
  allowed?: boolean;
}

export function choosePublication(scope: PublicationScope) {
  return decide(scope, [{
    when: { checkpointMatches: { eq: true }, readerMatches: { eq: true } },
    then: 'admit',
    label: 'The fresh native checkpoint and accepted reader cut still match',
  }], 'refuse');
}
