import { useEffect, useRef, useState } from 'react';
import {
  fetchDiscoverRun,
  startDiscoverRun,
  type DiscoverRunSnapshot,
} from '../../api';

const POLL_MS = 1000;

export function OpsPage() {
  const [limit, setLimit] = useState(50);
  const [run, setRun] = useState<DiscoverRunSnapshot | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const runId = run?.id;

  useEffect(() => {
    if (!runId || run?.status !== 'running') return;

    const timer = window.setInterval(() => {
      void fetchDiscoverRun(runId)
        .then((next) => setRun(next))
        .catch((err) =>
          setError(err instanceof Error ? err.message : 'Poll failed')
        );
    }, POLL_MS);

    return () => window.clearInterval(timer);
  }, [runId, run?.status]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run?.log.length]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startDiscoverRun(limit);
      const snapshot = await fetchDiscoverRun(id);
      setRun(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start discover');
    } finally {
      setStarting(false);
    }
  }

  const busy = starting || run?.status === 'running';

  return (
    <div className="ops-page">
      <h2 className="import-title">Operations</h2>
      <p className="import-help">
        Run multi-source discovery from the UI. Autopilot stays CLI-only:{' '}
        <code>npm run jobs:auto-apply</code>.
      </p>

      <div className="ops-form">
        <label className="ops-label" htmlFor="discover-limit">
          Max new jobs
        </label>
        <input
          id="discover-limit"
          type="number"
          min={1}
          max={5000}
          value={limit}
          disabled={busy}
          onChange={(e) => setLimit(Number(e.target.value) || 1)}
        />
        <button
          type="button"
          className="primary"
          disabled={busy || limit < 1}
          onClick={() => void handleStart()}
        >
          {busy ? 'Discovering…' : 'Start Discover'}
        </button>
      </div>

      {error ? <div className="error">{error}</div> : null}

      {run ? (
        <div className="ops-progress">
          <div className="ops-status-row">
            <span className={`status status-${run.status}`}>{run.status}</span>
            <span className="muted">
              inserted {run.counters.inserted}
              {run.resultStatus ? ` · ${run.resultStatus}` : ''}
            </span>
          </div>
          <pre className="ops-log" ref={logRef}>
            {run.log.join('\n')}
          </pre>
        </div>
      ) : null}
    </div>
  );
}
