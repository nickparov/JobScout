import { useMemo, useState } from 'react';
import { RunEventTimeline } from '../../../components/runHistory/RunEventTimeline';
import type { RunHistoryEvent } from '../../../components/runHistory/types';
import type { JsonImportUploadDetail } from '../infrastructure/importUploadsApi';
import {
  filterEvents,
  formatImportRunWhen,
  importRunStatusLabel,
  uniqueSteps,
} from '../hooks/formatImportRun';

type ImportRunDetailsProps = {
  detail: JsonImportUploadDetail;
};

function toHistoryEvent(
  event: JsonImportUploadDetail['events'][number]
): RunHistoryEvent {
  return {
    id: event.id,
    seq: event.seq,
    createdAt: event.createdAt,
    level: event.level,
    title: event.eventType,
    subtitle: event.step,
    message: event.message,
    payload: event.payload,
  };
}

// Selected run: counters and its event timeline.
// Step/level filters live here and reset when the parent remounts a new run.
export function ImportRunDetails({ detail }: ImportRunDetailsProps) {
  const [filters, setFilters] = useState({ step: 'all', level: 'all' });
  const steps = useMemo(() => uniqueSteps(detail.events), [detail.events]);
  const events = useMemo(
    () => filterEvents(detail.events, filters).map(toHistoryEvent),
    [detail.events, filters]
  );

  function changeStep(step: string) {
    setFilters((previous) => ({ ...previous, step }));
  }

  function changeLevel(level: string) {
    setFilters((previous) => ({ ...previous, level }));
  }

  return (
    <div className="run-history-detail">
      <header className="run-history-detail-header">
        <div>
          <h3 className="run-history-detail-title">{detail.label}</h3>
          <p className="muted run-history-detail-meta">
            <span
              className={`run-history-status run-history-status--${detail.status}`}
            >
              {importRunStatusLabel(detail.status)}
            </span>
            {' · '}
            {formatImportRunWhen(detail.startedAt)}
            {detail.finishedAt
              ? ` → ${formatImportRunWhen(detail.finishedAt)}`
              : null}
          </p>
        </div>
        {detail.error ? <div className="error">{detail.error}</div> : null}
      </header>

      <dl className="run-history-metrics">
        <div>
          <dt>Read</dt>
          <dd>{detail.counters.read}</dd>
        </div>
        <div>
          <dt>Repaired</dt>
          <dd>{detail.counters.repaired}</dd>
        </div>
        <div>
          <dt>Invalid</dt>
          <dd>{detail.counters.invalid}</dd>
        </div>
        <div>
          <dt>Duplicates</dt>
          <dd>{detail.counters.duplicates}</dd>
        </div>
        <div>
          <dt>Inserted</dt>
          <dd>{detail.counters.inserted}</dd>
        </div>
        <div>
          <dt>Rediscovered</dt>
          <dd>{detail.counters.rediscovered}</dd>
        </div>
      </dl>

      <p className="muted run-history-config">
        Repair batch {detail.repairBatchSize} · concurrency{' '}
        {detail.repairConcurrency}
      </p>

      <div className="run-history-filters">
        <label>
          Step
          <select
            value={filters.step}
            onChange={(event) => changeStep(event.target.value)}
          >
            <option value="all">All</option>
            {steps.map((step) => (
              <option key={step} value={step}>
                {step}
              </option>
            ))}
          </select>
        </label>
        <label>
          Level
          <select
            value={filters.level}
            onChange={(event) => changeLevel(event.target.value)}
          >
            <option value="all">All</option>
            <option value="info">info</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </select>
        </label>
      </div>

      <RunEventTimeline events={events} />
    </div>
  );
}
