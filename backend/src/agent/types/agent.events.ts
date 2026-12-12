/**
 * Wire events shared with the frontend harness. Changing a name or payload is
 * a breaking change: update frontend/src/features/agent/lib/engine.ts too.
 */
export const AGENT_WS_EVENTS = {
  REGISTER_FRONTEND: 'register-frontend',
  RUN_AGENT: 'agent.run',
  CANCEL_RUN: 'agent.cancel',
  CANCEL_ACK: 'agent.cancel.ack',
  RUN_ACTIVE: 'agent.run.active',
  FEEDBACK: 'agent.feedback',

  RUN_STARTED: 'agent.run.started',
  RUN_ROUTE: 'agent.run.route',
  RUN_THINKING: 'agent.run.thinking',
  RUN_TASK_STARTED: 'agent.run.task.started',
  RUN_TASK_COMPLETED: 'agent.run.task.completed',
  RUN_RESULT: 'agent.run.result',

  TOOL_CALL: 'tool-call',
  TOOL_RESULT: 'tool-result',
  CONFIRMATION_REQUEST: 'confirmation-request',
  CONFIRMATION_ACCEPTED: 'confirmation-accepted',
  CONFIRMATION_REJECTED: 'confirmation-rejected',
} as const;

export type AgentWsEvent =
  (typeof AGENT_WS_EVENTS)[keyof typeof AGENT_WS_EVENTS];
