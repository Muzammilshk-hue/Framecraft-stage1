import type { ActivityEvent, ActivityEventType } from "../contracts/activity";
import type { StudioProjectContract } from "../contracts/studio-project";

export type ProjectCommand<TPayload = unknown> = {
  commandSchemaVersion: 1;
  commandId: string;
  projectId: string;
  expectedRevision: number;
  type: string;
  payload: TPayload;
  createdAt: string;
};

export type ActivityDraft = {
  type: ActivityEventType;
  targetIds: string[];
  payload: Record<string, unknown>;
};

export type CommandFailure = {
  code: "STALE_REVISION" | "INVALID_COMMAND" | "VALIDATION_FAILED" | "NOT_FOUND" | "UNSUPPORTED";
  message: string;
};

export type HandlerResult = { project: StudioProjectContract; drafts: ActivityDraft[]; inverse?: ProjectCommand };
export type HandlerExecution = { success: true; result: HandlerResult } | { success: false; error: CommandFailure };

export type CommandResult = { project: StudioProjectContract; events: ActivityEvent[]; inverse?: ProjectCommand };
export type CommandExecution = { success: true; result: CommandResult } | { success: false; error: CommandFailure };

export type DispatchOptions = { recordActivity: boolean };

/** Handlers are pure: they return the next project and activity drafts; the bus assigns revisions and sequences. */
export interface ProjectCommandHandler<TPayload = unknown> {
  readonly type: string;
  validate(project: StudioProjectContract, payload: TPayload): CommandFailure | null;
  execute(project: StudioProjectContract, command: ProjectCommand<TPayload>): HandlerExecution;
}

export type ProjectListener = (project: StudioProjectContract, events: ActivityEvent[]) => void;

export interface ProjectCommandBus {
  register(handler: ProjectCommandHandler): void;
  load(project: StudioProjectContract): void;
  current(): StudioProjectContract | null;
  dispatch(command: ProjectCommand, options?: DispatchOptions): Promise<CommandExecution>;
  subscribe(listener: ProjectListener): () => void;
}

export interface ProjectHistory {
  canUndo(projectId: string): boolean;
  canRedo(projectId: string): boolean;
  undo(projectId: string): Promise<CommandExecution>;
  redo(projectId: string): Promise<CommandExecution>;
  clear(projectId: string): Promise<void>;
}

export interface HistoryPersistence {
  load(projectId: string): Promise<HistoryEntry[]>;
  append(projectId: string, entry: HistoryEntry): Promise<void>;
  truncateRedo(projectId: string, cursor: number): Promise<void>;
  setCursor(projectId: string, cursor: number): Promise<void>;
}

export type HistoryEntry = { command: ProjectCommand; inverse: ProjectCommand; revisionAfter: number };
