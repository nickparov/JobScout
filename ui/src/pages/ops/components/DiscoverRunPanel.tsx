import { useEffect, useRef } from "react";
import type { DiscoverRunSnapshot } from "../../../api";

const STATUS_LABEL: Record<DiscoverRunSnapshot["status"], string> = {
  running: "Running",
  cancelling: "Stopping",
  completed: "Completed",
  failed: "Failed",
};

type DiscoverRunPanelProps = {
  run: DiscoverRunSnapshot;
  targetLimit?: number;
};

export function DiscoverRunPanel({ run, targetLimit }: DiscoverRunPanelProps) {
  const logRef = useRef<HTMLPreElement>(null);
  const isLive = run.status === "running" || run.status === "cancelling";
  const inserted = run.counters.inserted;
  const progressPct =
    targetLimit && targetLimit > 0
      ? Math.min(100, Math.round((inserted / targetLimit) * 100))
      : null;

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run.log.length]);

  return (
    <section className={`ops-run-panel${isLive ? " is-live" : ""}`} aria-live="polite">
      <div className="ops-run-header">
        <div className="ops-run-title-row">
          <h3 className="ops-run-title">Latest run</h3>
          <span className={`status status-${run.status}`}>
            {isLive ? <span className="ops-status-dot" aria-hidden /> : null}
            {STATUS_LABEL[run.status]}
          </span>
        </div>
        <p className="ops-run-meta muted">
          Started {formatWhen(run.startedAt)}
          {run.finishedAt ? ` · Finished ${formatWhen(run.finishedAt)}` : null}
          {run.resultStatus ? ` · ${humanizeResultStatus(run.resultStatus)}` : null}
        </p>
      </div>

      {progressPct !== null ? (
        <div
          className="ops-progress-block"
          aria-label={`Inserted ${inserted} of ${targetLimit}`}
        >
          <div className="ops-progress-meta">
            <span>Progress</span>
            <span>
              {inserted} / {targetLimit} new jobs
            </span>
          </div>
          <div className="ops-progress-track">
            <div
              className="ops-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      ) : null}

      <dl className="ops-counters">
        <div>
          <dt>Inserted</dt>
          <dd>{run.counters.inserted}</dd>
        </div>
        <div>
          <dt>Filtered</dt>
          <dd>{run.counters.filteredOut}</dd>
        </div>
        <div>
          <dt>Duplicates</dt>
          <dd>{run.counters.duplicates}</dd>
        </div>
        <div>
          <dt>Rediscovered</dt>
          <dd>{run.counters.rediscovered}</dd>
        </div>
      </dl>

      {run.error ? <div className="error">{run.error}</div> : null}

      <div className="ops-log-shell">
        <div className="ops-log-header">
          <span>Activity log</span>
          <span className="muted">{run.log.length} lines</span>
        </div>
        <pre className="ops-log" ref={logRef}>
          {run.log.length > 0 ? run.log.join("\n") : "Waiting for progress…"}
        </pre>
      </div>
    </section>
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function humanizeResultStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}
