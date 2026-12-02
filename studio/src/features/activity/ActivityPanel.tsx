import type { ActivityEvent } from "../../contracts/activity";

export function ActivityPanel({ events }: { events: readonly ActivityEvent[] }) {
  return (
    <section className="activity-card" aria-labelledby="activity-title">
      <div className="section-heading">
        <span id="activity-title">Activity</span>
        <span className="mini-status">{events.length}</span>
      </div>
      {events.length === 0 ? (
        <p className="inspector-empty">Editing actions from this session are logged here.</p>
      ) : (
        <ol className="activity-list">
          {events.map((event, index) => (
            <li key={`${event.type}-${index}`}>{event.type}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
