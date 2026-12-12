import {
  Inject,
  Logger,
  UsePipes,
  ValidationPipe,
  forwardRef,
} from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import type { Socket } from 'socket.io';
import { AgentService } from './agent.service';
import { TelemetryService } from '../telemetry';
import { ToolCallError } from './types/agent.errors';
import { AGENT_WS_EVENTS, type AgentWsEvent } from './types/agent.events';
import type { ConfirmationAnswer } from './types/agent.types';

/** An element the user attached as context, so "this" and "these boxes" resolve. */
class RunSelectionDto {
  @IsString()
  @IsNotEmpty()
  id!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;
}

/** One earlier question and its answer, so the model remembers the chat the user sees. */
class ChatTurnDto {
  @IsString()
  @MaxLength(4000)
  prompt!: string;

  @IsString()
  @MaxLength(4000)
  answer!: string;
}

class RunAgentDto {
  @IsString()
  @IsNotEmpty()
  prompt!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RunSelectionDto)
  selections?: RunSelectionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  history?: ChatTurnDto[];

  @IsOptional()
  @IsBoolean()
  images?: boolean;
}

/** What the user did with a finished run's changes; Undo is the only action today. */
class FeedbackDto {
  @IsString()
  @IsNotEmpty()
  runId!: string;

  @IsIn(['undo'])
  action!: 'undo';
}

interface PendingConfirmation {
  sessionId: string;
  resolve: (answer: ConfirmationAnswer) => void;
  timer: ReturnType<typeof setTimeout>;
  /** What was sent, so a reloaded page can be shown the same card again. */
  request: Record<string, unknown>;
}

interface PendingToolCall {
  sessionId: string;
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Everything that crosses the socket: connections, run/cancel messages in,
 * events out, and tool calls the browser runs and answers. Events are
 * addressed by session, not socket, because socket ids change on reconnect.
 */
@WebSocketGateway()
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class SocketService implements OnGatewayDisconnect {
  private readonly logger = new Logger(SocketService.name);
  private readonly socketsBySession = new Map<string, Socket>();
  private readonly sessionsBySocketId = new Map<string, string>();
  private readonly pendingToolCalls = new Map<string, PendingToolCall>();
  private readonly pendingConfirmations = new Map<
    string,
    PendingConfirmation
  >();

  // forwardRef: AgentService needs this service for tools and events, and this one hands runs to it.
  constructor(
    @Inject(forwardRef(() => AgentService))
    private readonly agent: AgentService,
    private readonly telemetry: TelemetryService,
  ) {}

  handleDisconnect(socket: Socket): void {
    const sessionId = this.sessionsBySocketId.get(socket.id);
    this.sessionsBySocketId.delete(socket.id);
    if (sessionId && this.socketsBySession.get(sessionId)?.id === socket.id) {
      this.socketsBySession.delete(sessionId);
    }
  }

  /** The browser resends its per-tab sessionId on every connect, so a run survives a reconnect. */
  @SubscribeMessage(AGENT_WS_EVENTS.REGISTER_FRONTEND)
  handleRegister(
    @MessageBody() data: { sessionId?: string; fresh?: boolean } | undefined,
    @ConnectedSocket() socket: Socket,
  ): void {
    const sessionId = data?.sessionId ?? socket.id;
    this.register(sessionId, socket);
    if (data?.fresh) this.recoverAfterReload(sessionId, socket);
    // A reloaded page uses this to tell a run still in progress from one that ended while it was gone.
    socket.emit(AGENT_WS_EVENTS.RUN_ACTIVE, {
      runId: this.agent.activeRunId(sessionId),
    });
  }

  @SubscribeMessage(AGENT_WS_EVENTS.RUN_AGENT)
  handleRun(
    @MessageBody() data: RunAgentDto,
    @ConnectedSocket() socket: Socket,
  ): void {
    this.logger.log(`agent.run: ${data.prompt.length} chars`);
    // Not awaited: the run reports through its own events, and run() never throws.
    void this.agent.run({
      sessionId: this.resolveSessionId(socket),
      prompt: data.prompt,
      selections: data.selections,
      history: data.history,
      images: data.images,
    });
  }

  @SubscribeMessage(AGENT_WS_EVENTS.CANCEL_RUN)
  handleCancel(
    @MessageBody() data: { runId: string },
    @ConnectedSocket() socket: Socket,
  ): void {
    const cancelled = this.agent.cancel(
      data.runId,
      this.resolveSessionId(socket),
    );
    socket.emit(AGENT_WS_EVENTS.CANCEL_ACK, { runId: data.runId, cancelled });
  }

  /** An Undo of a run's changes, recorded as telemetry. */
  @SubscribeMessage(AGENT_WS_EVENTS.FEEDBACK)
  handleFeedback(
    @MessageBody() data: FeedbackDto,
    @ConnectedSocket() socket: Socket,
  ): void {
    // Only a tab that registered a session can report on a run.
    if (!this.sessionsBySocketId.has(socket.id)) return;
    this.telemetry.recordFeedback(data.runId, data.action);
  }

  @SubscribeMessage(AGENT_WS_EVENTS.TOOL_RESULT)
  handleToolResult(
    @MessageBody() data: { id: string; result: unknown },
    @ConnectedSocket() socket: Socket,
  ): void {
    const pending = this.pendingToolCalls.get(data.id);
    if (!pending) return;

    // A result is only trusted from the session that was asked.
    if (this.sessionsBySocketId.get(socket.id) !== pending.sessionId) {
      this.logger.warn(
        `Tool result ${data.id} ignored: sent from another session`,
      );
      return;
    }

    clearTimeout(pending.timer);
    this.pendingToolCalls.delete(data.id);

    // The browser reports a failed tool as { error } rather than a separate event.
    const error = (data.result as { error?: unknown } | null)?.error;
    if (typeof error === 'string') {
      pending.reject(new ToolCallError(error));
      return;
    }
    pending.resolve(data.result);
  }

  @SubscribeMessage(AGENT_WS_EVENTS.CONFIRMATION_ACCEPTED)
  handleConfirmationAccepted(
    @MessageBody() data: { id: string; items?: unknown },
    @ConnectedSocket() socket: Socket,
  ): void {
    // A change to several elements can be allowed in part: `items` lists the allowed ones.
    const items = Array.isArray(data.items)
      ? data.items.filter(
          (i): i is number => typeof i === 'number' && Number.isInteger(i),
        )
      : undefined;
    this.settleConfirmation(data.id, { accepted: true, items }, socket);
  }

  @SubscribeMessage(AGENT_WS_EVENTS.CONFIRMATION_REJECTED)
  handleConfirmationRejected(
    @MessageBody() data: { id: string },
    @ConnectedSocket() socket: Socket,
  ): void {
    this.settleConfirmation(data.id, { accepted: false }, socket);
  }

  /**
   * Asks the user to allow a change before it runs. Resolves not-accepted on a
   * decline, a timeout or a cancelled run, so the caller never writes without
   * an explicit yes.
   */
  requestConfirmation(
    sessionId: string,
    payload: {
      tool: string;
      args: Record<string, unknown>;
      description: string;
      items: Array<{
        id: string;
        label: string;
        before?: string;
        after?: string;
      }>;
    },
    options: { timeoutMs: number; signal?: AbortSignal },
  ): Promise<ConfirmationAnswer> {
    const socket = this.socketsBySession.get(sessionId);
    if (!socket || options.signal?.aborted)
      return Promise.resolve({ accepted: false });

    const id = randomUUID();
    return new Promise<ConfirmationAnswer>((resolve) => {
      const settle = (answer: ConfirmationAnswer) => {
        clearTimeout(timer);
        this.pendingConfirmations.delete(id);
        options.signal?.removeEventListener('abort', onAbort);
        resolve(answer);
      };
      const onAbort = () => settle({ accepted: false });
      const timer = setTimeout(
        () => settle({ accepted: false }),
        options.timeoutMs,
      );
      options.signal?.addEventListener('abort', onAbort);
      const request = { id, ...payload };
      this.pendingConfirmations.set(id, {
        sessionId,
        resolve: settle,
        timer,
        request,
      });
      socket.emit(AGENT_WS_EVENTS.CONFIRMATION_REQUEST, request);
    });
  }

  isConnected(sessionId: string): boolean {
    return this.socketsBySession.has(sessionId);
  }

  emit(sessionId: string, event: AgentWsEvent, payload: object): void {
    this.socketsBySession.get(sessionId)?.emit(event, payload);
  }

  /** Asks the browser to run a tool and waits for its tool-result. */
  executeTool(
    sessionId: string,
    name: string,
    args: Record<string, unknown>,
    timeoutMs: number,
    id: string = randomUUID(),
  ): Promise<unknown> {
    const socket = this.socketsBySession.get(sessionId);
    if (!socket) {
      return Promise.reject(
        new ToolCallError(
          'No whiteboard connection for this run',
          'NO_SESSION',
        ),
      );
    }

    const result = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingToolCalls.delete(id);
        reject(
          new ToolCallError(
            `"${name}" timed out after ${timeoutMs}ms`,
            'TOOL_TIMEOUT',
          ),
        );
      }, timeoutMs);
      this.pendingToolCalls.set(id, { sessionId, resolve, reject, timer });
    });

    socket.emit(AGENT_WS_EVENTS.TOOL_CALL, { id, name, args });
    return result;
  }

  /**
   * A reloaded page lost whatever was in flight: tool calls it will never
   * answer fail now (instead of after their timeout) so the model can call
   * again, and an open confirmation is shown again so the user can still answer.
   */
  private recoverAfterReload(sessionId: string, socket: Socket): void {
    for (const [id, pending] of this.pendingToolCalls) {
      if (pending.sessionId !== sessionId) continue;
      clearTimeout(pending.timer);
      this.pendingToolCalls.delete(id);
      pending.reject(
        new ToolCallError(
          'The page reloaded before this finished. Call the tool again if you still need it.',
          'PAGE_RELOADED',
        ),
      );
    }
    for (const pending of this.pendingConfirmations.values()) {
      if (pending.sessionId === sessionId) {
        socket.emit(AGENT_WS_EVENTS.CONFIRMATION_REQUEST, pending.request);
      }
    }
  }

  private settleConfirmation(
    id: string,
    answer: ConfirmationAnswer,
    socket: Socket,
  ): void {
    const pending = this.pendingConfirmations.get(id);
    if (!pending) return;
    // Only the tab that was asked can answer.
    if (this.sessionsBySocketId.get(socket.id) !== pending.sessionId) return;
    pending.resolve(answer);
  }

  private register(sessionId: string, socket: Socket): void {
    const previous = this.socketsBySession.get(sessionId);
    if (previous && previous.id !== socket.id) {
      this.sessionsBySocketId.delete(previous.id);
    }
    this.socketsBySession.set(sessionId, socket);
    this.sessionsBySocketId.set(socket.id, sessionId);
    this.logger.log(`Session ${sessionId} bound to socket ${socket.id}`);
  }

  /** A socket that never sent register-frontend gets a session keyed by its own id. */
  private resolveSessionId(socket: Socket): string {
    const existing = this.sessionsBySocketId.get(socket.id);
    if (existing) return existing;
    this.register(socket.id, socket);
    return socket.id;
  }
}
