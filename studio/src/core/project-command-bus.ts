import { validateActivityEvent, type ActivityEvent } from "../contracts/activity";
import type { StudioProjectContract } from "../contracts/studio-project";
import type {
  CommandExecution,
  CommandFailure,
  DispatchOptions,
  ProjectCommand,
  ProjectCommandBus,
  ProjectCommandHandler,
  ProjectListener,
} from "./commands";
import { createStudioId } from "./ids";
import { validateEditedProject } from "./project-rules";

export const MAX_RETAINED_ACTIVITY_EVENTS = 1000;

const fail = (code: CommandFailure["code"], message: string): CommandExecution => ({ success: false, error: { code, message } });

/** Applies one command at a time: revision check, handler validation, activity stamping, then whole-project validation. */
export class ProjectCommandBusImpl implements ProjectCommandBus {
  private readonly handlers = new Map<string, ProjectCommandHandler>();
  private readonly listeners = new Set<ProjectListener>();
  private project: StudioProjectContract | null = null;

  register(handler: ProjectCommandHandler): void {
    if (this.handlers.has(handler.type)) throw new Error(`Command handler already registered: ${handler.type}`);
    this.handlers.set(handler.type, handler);
  }

  load(project: StudioProjectContract): void {
    this.project = project;
  }

  current(): StudioProjectContract | null {
    return this.project;
  }

  subscribe(listener: ProjectListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async dispatch(command: ProjectCommand, options: DispatchOptions = { recordActivity: true }): Promise<CommandExecution> {
    const project = this.project;
    if (!project) return fail("NOT_FOUND", "No project is open.");
    if (command.projectId !== project.projectId) return fail("INVALID_COMMAND", "The command targets a different project.");
    if (command.expectedRevision !== project.revision) {
      return fail("STALE_REVISION", `Expected revision ${command.expectedRevision}, but the project is at revision ${project.revision}.`);
    }
    const handler = this.handlers.get(command.type);
    if (!handler) return fail("UNSUPPORTED", `No handler is registered for ${command.type}.`);
    const invalid = handler.validate(project, command.payload);
    if (invalid) return { success: false, error: invalid };

    const outcome = handler.execute(project, command);
    if (!outcome.success) return outcome;

    const revision = project.revision + 1;
    const occurredAt = new Date().toISOString();
    const sequenceBase = project.activity.sequence;
    const events: ActivityEvent[] = [];
    if (options.recordActivity) {
      for (const [index, draft] of outcome.result.drafts.entries()) {
        const parsed = validateActivityEvent({
          eventSchemaVersion: 1,
          eventId: createStudioId("event"),
          projectId: project.projectId,
          projectRevision: revision,
          sequence: sequenceBase + index + 1,
          occurredAt,
          actor: "user",
          type: draft.type,
          targetIds: draft.targetIds,
          payload: draft.payload,
          origin: { actionId: command.commandId },
        });
        if (!parsed.success) {
          return fail("VALIDATION_FAILED", parsed.issues.map(({ path, message }) => `${path}: ${message}`).join("; "));
        }
        events.push(parsed.data);
      }
    }

    const retained = [...project.activity.events, ...events].slice(-MAX_RETAINED_ACTIVITY_EVENTS);
    const next: StudioProjectContract = {
      ...outcome.result.project,
      revision,
      updatedAt: occurredAt,
      activity: {
        schemaVersion: 1,
        sequence: events.at(-1)?.sequence ?? sequenceBase,
        events: retained,
      },
    };
    const violation = validateEditedProject(next);
    if (violation) return fail("VALIDATION_FAILED", violation);

    this.project = next;
    for (const listener of this.listeners) listener(next, events);
    return { success: true, result: { project: next, events, inverse: outcome.result.inverse } };
  }
}
