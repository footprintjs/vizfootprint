import { expect, it } from 'vitest';
import { openPointApproval } from 'vizfootprint/agent';
import { runPointApprovalConsumer } from './point-approval.consumer.mjs';

it('supports one exact approved act and its receipt through the public consumer entry', async () => {
  expect(await runPointApprovalConsumer(openPointApproval)).toEqual({ commitId: 's2', commits: 2, spent: true });
});
