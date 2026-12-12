import { useMemo } from 'react';
import type { JsonImportUploadDetail } from '../infrastructure/importUploadsApi';
import {
  filterEvents,
  formatUploadWhen,
  uniqueSteps,
  uploadStatusLabel,
} from '../application/formatUpload';
import { ImportEventTimeline } from './ImportEventTimeline';

type UploadDetailProps = {
  detail: JsonImportUploadDetail;
  stepFilter: string;
  levelFilter: string;
  onStepFilterChange: (step: string) => void;
  onLevelFilterChange: (level: string) => void;
};

export function UploadDetail({
  detail,
  stepFilter,
  levelFilter,
  onStepFilterChange,
  onLevelFilterChange,
}: UploadDetailProps) {
  const steps = useMemo(() => uniqueSteps(detail.events), [detail.events]);
  const events = useMemo(
    () =>
      filterEvents(detail.events, {
        step: stepFilter,
        level: levelFilter,
      }),
    [detail.events, stepFilter, levelFilter]
  );

  return (
    <div className="import-debug-detail">
      <header className="import-debug-detail-header">
        <div>
          <h3 className="import-debug-detail-title">{detail.label}</h3>
          <p className="muted import-debug-detail-meta">
            <span
              className={`import-debug-status import-debug-status--${detail.status}`}
            >
              {uploadStatusLabel(detail.status)}
            </span>
            {' · '}
            {formatUploadWhen(detail.startedAt)}
            {detail.finishedAt
              ? ` → ${formatUploadWhen(detail.finishedAt)}`
              : null}
          </p>
        </div>
        {detail.error ? <div className="error">{detail.error}</div> : null}
      </header>

      <dl className="import-debug-metrics">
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

      <p className="muted import-debug-config">
        Repair batch {detail.repairBatchSize} · concurrency{' '}
        {detail.repairConcurrency}
      </p>

      <div className="import-debug-filters">
        <label>
          Step
          <select
            value={stepFilter}
            onChange={(e) => onStepFilterChange(e.target.value)}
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
            value={levelFilter}
            onChange={(e) => onLevelFilterChange(e.target.value)}
          >
            <option value="all">All</option>
            <option value="info">info</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </select>
        </label>
      </div>

      <ImportEventTimeline events={events} />
    </div>
  );
}
