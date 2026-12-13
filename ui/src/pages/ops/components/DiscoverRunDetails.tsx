import { useMemo, useState } from 'react';
import { RunEventTimeline } from '../../../components/runHistory/RunEventTimeline';
import type { RunHistoryEvent } from '../../../components/runHistory/types';
import type { DiscoverRunSnapshot } from '../infrastructure/discoverRunsApi';
import {
  discoverRunStatusLabel,
  formatDiscoverRunWhen,
  humanizeResultStatus,
} from '../hooks/formatDiscoverRun';

type DiscoverRunDetailsProps = {
  detail: DiscoverRunSnapshot;
  targetLimit?: number;
};

function toHistoryEvent(
  event: DiscoverRunSnapshot['events'][number]
): RunHistoryEvent {
  return {
    id: event.id,
    seq: event.seq,
    createdAt: event.createdAt,
    level: event.level,
    title: event.level,
    message: event.message,
  };
}

/** Selected discover run: progress, counters, and leveled activity timeline. */
export function DiscoverRunDetails({
  detail,
  targetLimit,
}: DiscoverRunDetailsProps) {
  const [levelFilter, setLevelFilter] = useState('all');
  const isLive =
    detail.status === 'running' || detail.status === 'cancelling';
  const inserted = detail.counters.inserted;
  const progressPct =
    targetLimit && targetLimit > 0
      ? Math.min(100, Math.round((inserted / targetLimit) * 100))
      : null;

  const events = useMemo(() => {
    const mapped = (detail.events ?? []).map(toHistoryEvent);
    if (levelFilter === 'all') return mapped;
    return mapped.filter((event) => event.level === levelFilter);
  }, [detail.events, levelFilter]);

  return (
    <div className={`run-history-detail${isLive ? ' is-live' : ''}`}>
      <header className="run-history-detail-header">
        <div>
          <h3 className="run-history-detail-title">Discover run</h3>
          <p className="muted run-history-detail-meta">
            <span
              className={`run-history-status run-history-status--${detail.status}`}
            >
              {isLive ? <span className="ops-status-dot" aria-hidden /> : null}
              {discoverRunStatusLabel(detail.status)}
            </span>
            {' · '}
            Started {formatDiscoverRunWhen(detail.startedAt)}
            {detail.finishedAt
              ? ` · Finished ${formatDiscoverRunWhen(detail.finishedAt)}`
              : null}
            {detail.resultStatus
              ? ` · ${humanizeResultStatus(detail.resultStatus)}`
              : null}
          </p>
        </div>
        {detail.error ? <div className="error">{detail.error}</div> : null}
      </header>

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

      <dl className="run-history-metrics">
        <div>
          <dt>Inserted</dt>
          <dd>{detail.counters.inserted}</dd>
        </div>
        <div>
          <dt>Filtered</dt>
          <dd>{detail.counters.filteredOut}</dd>
        </div>
        <div>
          <dt>Duplicates</dt>
          <dd>{detail.counters.duplicates}</dd>
        </div>
        <div>
          <dt>Rediscovered</dt>
          <dd>{detail.counters.rediscovered}</dd>
        </div>
      </dl>

      <div className="run-history-filters">
        <label>
          Level
          <select
            value={levelFilter}
            onChange={(event) => setLevelFilter(event.target.value)}
          >
            <option value="all">All</option>
            <option value="info">info</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </select>
        </label>
      </div>

      <RunEventTimeline events={events} followLatest={isLive} />
    </div>
  );
}
