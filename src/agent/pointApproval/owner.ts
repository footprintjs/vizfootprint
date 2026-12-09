import type { DashboardDef } from '../../def/types.js';
import { buildDashboard } from '../../def/buildDashboard.js';
import { NativeAppendRefused } from '../../log/appendGuard.js';
import { parseAgentCall } from '../../log/agentCall.js';
import type { AgentCallIdentity } from '../../log/agentCall.js';
import { identifier } from '../../log/approval.js';
import { declineAct, type DeclineOwner } from '../../session/approvedAct.js';
import { fixedInlineProfile } from '../../session/columnHistory/profile.js';
import { offerStampOf } from '../../session/offers.js';
import { openOrderedHistory } from '../../session/orderedHistory/journal.js';
import type { StreamIdentity } from '../../session/orderedHistory/types.js';
import { dispatchApprovedPoint, readPointTip } from '../../session/pointApproval/native.js';
import type { VizPrepare, VizPrepared, VizToolCallContext, VizToolsPort } from '../port.js';
import { heldAt, landPrepared, readyCall, refusedCall } from '../prepared.js';
import { vizAsTools } from '../vizAsTools.js';
import { runPointApplication } from './applyChart.js';
import { admit } from '../toolArguments/admit.js';
import { heldCopy } from '../heldCopy.js';

type Point = Readonly<{ viewId: string; table: string; field: string; value: string | number | boolean; asOf: string }>;

export interface PointApprovalAsk {
  readonly askId: string;
  readonly point: Point;
  readonly agentCall: Readonly<{ runId: string; toolCallId: string }>;
  readonly expiresAt: number;
}

export interface PointWriteGrant {
  readonly human: string;
  readonly expiresAt: number;
  /** Optional synchronous policy, evaluated before the final private check. */
  readonly allows?: (ask: PointApprovalAsk) => boolean;
}

export interface PointAuditGrant {
  readonly recipient: string;
  readonly expiresAt: number;
  readonly allows?: (askId: string, decisionId: string) => boolean | Promise<boolean>;
}

export interface PointAppendReceipt {
  readonly ok: true;
  readonly status: 'recorded';
  readonly askId: string;
  readonly decisionId: string;
  readonly human: string;
  readonly commitId: string;
  readonly agentCall: AgentCallIdentity;
  readonly requestedBy: 'agent';
  readonly spent: true;
}

type Decision = {
  askId: string;
  decisionId: string;
  human: string;
  status: 'approved' | 'declined' | 'withdrawn' | 'retired' | 'recorded';
  receipt?: PointAppendReceipt;
};

type WriteLease = Readonly<PointWriteGrant>;
type AuditLease = Readonly<PointAuditGrant>;
type Position = NonNullable<ReturnType<typeof readPointTip>> & { length: number; witness: string };
type Attempt = { ask: PointApprovalAsk; lease: WriteLease; position: Position; decision?: Decision; reserved: boolean };

const unavailable = Object.freeze({ ok: false, reason: 'POINT_APPROVAL_UNAVAILABLE' } as const);
const READS = new Set(['viz.whats_here', 'viz.why', 'viz.compare']);
const ASK_MS = 60_000;
const MAX_DECISIONS = 256;

function scalar(value: unknown): value is Point['value'] {
  return typeof value === 'boolean' || (typeof value === 'string' && value.length <= 4096) ||
    (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0));
}

function unexpired(expiresAt: number, now: number): boolean {
  return Number.isSafeInteger(expiresAt) && now < expiresAt;
}

function pointInput(raw: unknown, viewId: string, table: string, columns: readonly string[]): Point | undefined {
  // The names come from the schema this port serves. What is admitted is plain data: no getter or Proxy trap runs below.
  const admitted = admit(pointTool.inputSchema, raw);
  if ('refused' in admitted) return;
  const { verb, viewId: view, field, value, asOf } = admitted.args;
  if (verb !== 'select' || view !== viewId || typeof field !== 'string' || !columns.includes(field) ||
    !scalar(value) || typeof asOf !== 'string') return;
  return Object.freeze({ viewId, table, field, value, asOf });
}

const pointTool = {
  name: 'viz.dispatch',
  description: 'Request human approval for one point selection on the current dashboard.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['verb', 'viewId', 'field', 'value', 'asOf'],
    properties: {
      verb: { const: 'select' },
      viewId: { type: 'string' },
      field: { type: 'string' },
      value: { type: ['string', 'number', 'boolean'] },
      asOf: { type: 'string' },
    },
  },
};

/**
 * Open a host-owned session with a restricted agent port and a separate authority door.
 * Only the agent port may be exposed to the model. The host owns authentication,
 * invalidation, and any subsequent external delivery.
 */
export function openPointApproval(definition: DashboardDef, identity: StreamIdentity) {
  const profile = fixedInlineProfile(definition);
  const session = buildDashboard(profile.def).createSession();
  const history = Object.freeze(openOrderedHistory(session, identity));
  const ordinary = vizAsTools(session, { as: 'agent' });
  const tools = ordinary.tools().filter(tool => READS.has(tool.name));
  let pending: Attempt | undefined;
  let write: WriteLease | undefined;
  let audit: AuditLease | undefined;
  let closed = false;
  const decisions = new Map<string, Decision>();
  let latestTime = Date.now();
  let lastTick = performance.now();
  function now(): number {
    const tick = performance.now();
    latestTime = Math.max(Date.now(), latestTime + Math.max(0, tick - lastTick));
    lastTick = tick;
    return Math.floor(latestTime);
  }

  function position(): Position | undefined {
    const tip = readPointTip(session);
    if (!tip || !history.complete) return;
    const length = history.length;
    const witness = history.witness(length);
    if (witness !== undefined) return { ...tip, length, witness };
  }

  function retire(attempt: Attempt | undefined): void {
    if (attempt?.decision?.status === 'approved') attempt.decision.status = 'retired';
    if (pending === attempt) pending = undefined;
  }

  function live(attempt: Attempt, now: number): boolean {
    if (closed || pending !== attempt || write !== attempt.lease || !unexpired(attempt.ask.expiresAt, now)) return false;
    const current = position();
    const { ref, commitId, length, witness } = attempt.position;
    return current?.ref === ref && current.commitId === commitId && current.length === length && current.witness === witness;
  }

  /** The dispatch ask: the point is read and the ask is made when the call lands, never when it is prepared. */
  function askFor(args: unknown, context?: VizToolCallContext) {
    if (closed || decisions.size >= MAX_DECISIONS) return unavailable;
    const point = pointInput(args, profile.view, profile.table, profile.columns);
    const caller = parseAgentCall(context, { hostContext: true });
    const issuedAt = now();
    const tip = position();
    const lease = write;
    if (closed || !point || !caller.ok || !identifier(caller.identity?.runId) || !identifier(caller.identity?.toolCallId) ||
        !tip || point.asOf !== offerStampOf(tip.commitId) || !lease || !unexpired(lease.expiresAt, issuedAt)) return unavailable;
    if (pending && live(pending, issuedAt)) return unavailable;
    retire(pending);
    const agentCall = Object.freeze({ runId: caller.identity.runId, toolCallId: caller.identity.toolCallId });
    const ask = Object.freeze({ askId: crypto.randomUUID(), point, agentCall, expiresAt: Math.min(lease.expiresAt, issuedAt + ASK_MS) });
    pending = { ask, lease, position: tip, reserved: false };
    return { ok: true, status: 'awaiting-approval', askId: ask.askId };
  }

  /** Read a call; land nothing. A read lands through the ordinary port; a dispatch lands as an ask, so it hands no `act`. */
  function prepareNow(name: string, sentArgs?: unknown, sentContext?: VizToolCallContext): VizPrepared {
    if (closed) return refusedCall(unavailable);
    // what is read is held: a later change to the caller's arguments or context changes nothing that lands
    const [args, context] = [heldCopy(sentArgs), heldCopy(sentContext)];
    if (READS.has(name)) return readyCall(name.slice('viz.'.length), () => (closed ? unavailable : ordinary.call(name, args, context)), heldAt(session));
    if (name !== 'viz.dispatch' || decisions.size >= MAX_DECISIONS) return refusedCall(unavailable);
    // a dispatch here lands an ask, not an act: the yes and the no are this door's own (`answer`), so the call holds no act
    return readyCall('dispatch', () => askFor(args, context), heldAt(session));
  }

  const agentPort: VizToolsPort & VizPrepare = Object.freeze({
    tools: () => structuredClone([...tools, pointTool]),
    async prepare(name: string, args?: unknown, context?: VizToolCallContext) {
      return prepareNow(name, args, context);
    },
    async call(name: string, args?: unknown, context?: VizToolCallContext) {
      return landPrepared(prepareNow(name, args, context));
    },
  });

  function readAsk(askId: string): PointApprovalAsk | undefined {
    const attempt = pending;
    if (!attempt || attempt.ask.askId !== askId) return;
    if (live(attempt, now())) return attempt.ask;
    retire(attempt);
  }

  function setWriteGrant(grant?: PointWriteGrant): void {
    const next = grant && Object.freeze({ human: grant.human, expiresAt: grant.expiresAt, allows: grant.allows });
    retire(pending);
    write = !closed && next && identifier(next.human) && unexpired(next.expiresAt, now()) ? next : undefined;
  }

  function answer(askId: string, decisionId: string, result: 'approve' | 'decline'): boolean {
    const attempt = pending;
    if (!attempt || attempt.ask.askId !== askId || attempt.decision || !identifier(decisionId) ||
        decisions.has(decisionId) || (result !== 'approve' && result !== 'decline')) return false;
    if (!live(attempt, now())) {
      retire(attempt);
      return false;
    }
    const decision: Decision = { askId, decisionId, human: attempt.lease.human, status: result === 'approve' ? 'approved' : 'declined' };
    attempt.decision = decision;
    decisions.set(decisionId, decision);
    if (result === 'decline') {
      // the no is recorded as something not done: one gap and its `refused` act, who asked and who declined
      const { point, agentCall } = attempt.ask;
      (session as typeof session & DeclineOwner)[declineAct]({ op: 'select', target: point.viewId, asked: 'agent', by: 'user', approver: decision.human, agentCall });
      retire(attempt);
    }
    return true;
  }

  function withdraw(askId: string, decisionId: string): boolean {
    const attempt = pending;
    if (!attempt || attempt.ask.askId !== askId || attempt.decision?.decisionId !== decisionId ||
        attempt.decision.status !== 'approved') return false;
    attempt.decision.status = 'withdrawn';
    retire(attempt);
    return true;
  }

  function reserve(askId: string, decisionId: string) {
    const attempt = pending;
    const decision = attempt?.decision;
    if (!attempt || attempt.ask.askId !== askId || decision?.decisionId !== decisionId ||
        decision.status !== 'approved' || attempt.reserved) return;
    if (!live(attempt, now())) {
      retire(attempt);
      return;
    }
    attempt.reserved = true;
    return () => land(attempt, decision);
  }

  async function land(attempt: Attempt, decision: Decision) {
    const { ask, position: origin } = attempt;
    const { askId, decisionId } = decision;
    const { viewId, field, value, asOf } = ask.point;
    let preparedReceipt: PointAppendReceipt | undefined;
    try {
      // the commit says who approved it: a person, under the label the write grant gave
      return await dispatchApprovedPoint(session, { viewId, field, value, asOf }, ask.agentCall, { by: 'user', approver: decision.human }, {
        prepare: () => !attempt.lease.allows || attempt.lease.allows(ask) === true,
        current(record) {
          if (!live(attempt, now()) || decision.status !== 'approved' || !attempt.reserved ||
              record.parent !== origin.commitId || record.kind !== 'point' || record.viewId !== viewId ||
              record.field !== field || !Object.is(record.value, value) || record.cause.requestedBy !== 'agent' ||
              record.cause.computedBy !== 'agent' || record.agentCall?.runId !== ask.agentCall.runId ||
              record.agentCall.toolCallId !== ask.agentCall.toolCallId ||
              record.approval?.by !== 'user' || record.approval.approver !== decision.human) return false;
          preparedReceipt = Object.freeze({ ok: true, status: 'recorded', askId, decisionId,
            human: decision.human, commitId: record.id, agentCall: record.agentCall, requestedBy: 'agent', spent: true });
          return true;
        },
        appended() {
          decision.receipt = preparedReceipt!;
          decision.status = 'recorded';
          retire(attempt);
        },
      });
    } catch (error) {
      if (error instanceof NativeAppendRefused) return;
      throw error;
    } finally {
      retire(attempt);
    }
  }

  async function apply(askId: string, decisionId: string) {
    return await runPointApplication(() => reserve(askId, decisionId)) ?? unavailable;
  }

  function setAuditGrant(grant?: PointAuditGrant) {
    const next = grant && Object.freeze({ recipient: grant.recipient, expiresAt: grant.expiresAt, allows: grant.allows });
    audit = !closed && next && identifier(next.recipient) && unexpired(next.expiresAt, now()) ? next : undefined;
    const lease = audit;
    return Object.freeze({
      async read(askId: string, decisionId: string) {
        if (closed || !lease || audit !== lease || !unexpired(lease.expiresAt, now())) return unavailable;
        try {
          if (lease.allows && await lease.allows(askId, decisionId) !== true) return unavailable;
        } catch {
          return unavailable;
        }
        const decision = decisions.get(decisionId);
        if (closed || audit !== lease || !unexpired(lease.expiresAt, now()) || decision?.askId !== askId) return unavailable;
        const { status, human, receipt } = decision;
        if (status === 'recorded') return receipt!;
        if (status === 'approved') return unavailable;
        return Object.freeze({ ok: true, status, askId, decisionId, human });
      },
    });
  }

  function close(): void {
    closed = true;
    setWriteGrant();
    setAuditGrant();
  }

  return Object.freeze({ session, history, agentPort, setWriteGrant, readAsk, answer, withdraw, apply, setAuditGrant, close });
}
