import { useState } from "react";
import type { ProjectSummary } from "../../storage/indexed-db";

export type ProjectPanelProps = {
  projects: readonly ProjectSummary[];
  currentProjectId: string | null;
  onCreate: (title: string) => void;
  onOpen: (projectId: string) => void;
};

export function ProjectPanel({ projects, currentProjectId, onCreate, onOpen }: ProjectPanelProps) {
  const [title, setTitle] = useState("");

  return (
    <section className="project-panel" aria-labelledby="project-panel-title">
      <div className="panel-heading">
        <h2 id="project-panel-title">Projects</h2>
      </div>
      <form
        className="project-create"
        onSubmit={(event) => {
          event.preventDefault();
          onCreate(title.trim() || "Untitled edit");
          setTitle("");
        }}
      >
        <label className="visually-hidden" htmlFor="new-project-title">Project name</label>
        <input id="new-project-title" className="text-input" value={title} placeholder="Untitled edit" maxLength={120} onChange={(event) => setTitle(event.currentTarget.value)} />
        <button type="submit" className="button button-subtle">New</button>
      </form>
      {projects.length === 0 ? (
        <p className="panel-empty">Projects saved on this device appear here.</p>
      ) : (
        <ul className="project-list">
          {projects.map((project) => {
            const current = project.projectId === currentProjectId;
            return (
              <li key={project.projectId}>
                <button
                  type="button"
                  className={`project-item${current ? " is-current" : ""}`}
                  aria-current={current ? "true" : undefined}
                  onClick={() => onOpen(project.projectId)}
                >
                  <strong>{project.title}</strong>
                  <small>{new Date(project.updatedAt).toLocaleString()} · schema v{project.schemaVersion}</small>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
