import { decide } from 'footprintjs';

export interface ApprovalRun {
  reserved: boolean;
}

export function chooseReservedApproval(scope: ApprovalRun) {
  return decide(scope, [{
    when: { reserved: { eq: true } },
    then: 'apply',
    label: 'The original live decision was reserved for this request',
  }], 'refuse');
}
