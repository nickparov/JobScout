import { useEffect, useState } from 'react';
import {
  cancelDiscoverRun,
  fetchDiscoverRun,
  fetchDiscoverRuns,
  startDiscoverRun,
  type DiscoveryLocationMode,
  type DiscoverRunSnapshot,
} from '../../api';
import { LocationModePicker } from './components/LocationModePicker';
import { RecentDiscoverRuns } from './components/RecentDiscoverRuns';

const LOCATION_MODE_KEY = 'jobscout.ops.locationMode';
const TARGET_LIMIT_KEY = 'jobscout.ops.discoverTargetLimit';

function readStoredLocationMode(): DiscoveryLocationMode {
  const stored = sessionStorage.getItem(LOCATION_MODE_KEY);
  if (
    stored === 'CHICAGO' ||
    stored === 'US_REMOTE' ||
    stored === 'US_HYBRID'
  ) {
    return stored;
  }
  return 'CHICAGO';
}

function readStoredTargetLimit(): number | undefined {
  const raw = sessionStorage.getItem(TARGET_LIMIT_KEY);
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function OpsPage() {
  const [limit, setLimit] = useState(50);
  const [locationMode, setLocationMode] = useState<DiscoveryLocationMode>(
    readStoredLocationMode
  );
  const [activeRun, setActiveRun] = useState<DiscoverRunSnapshot | null>(null);
  const [targetLimit, setTargetLimit] = useState<number | undefined>(
    readStoredTargetLimit
  );
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyKey, setHistoryKey] = useState(0);

  // Hydrate Start/Stop from the newest live run (no dedicated /active endpoint).
  useEffect(() => {
    void fetchDiscoverRuns(20)
      .then(async ({ runs }) => {
        const live = runs.find(
          (run) => run.status === 'running' || run.status === 'cancelling'
        );
        if (!live) return;
        const snapshot = await fetchDiscoverRun(live.id);
        setActiveRun(snapshot);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    sessionStorage.setItem(LOCATION_MODE_KEY, locationMode);
  }, [locationMode]);

  useEffect(() => {
    if (targetLimit !== undefined) {
      sessionStorage.setItem(TARGET_LIMIT_KEY, String(targetLimit));
    }
  }, [targetLimit]);

  // Keep Start/Stop busy state in sync with the in-process active run.
  useEffect(() => {
    if (
      !activeRun ||
      (activeRun.status !== 'running' && activeRun.status !== 'cancelling')
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchDiscoverRun(activeRun.id)
        .then(setActiveRun)
        .catch(() => undefined);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeRun?.id, activeRun?.status]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startDiscoverRun(limit, locationMode);
      setTargetLimit(limit);
      const snapshot = await fetchDiscoverRun(id);
      setActiveRun(snapshot);
      setHistoryKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start discover');
    } finally {
      setStarting(false);
    }
  }

  async function handleStop() {
    if (!activeRun || activeRun.status !== 'running') return;
    setStopping(true);
    setError(null);
    try {
      const snapshot = await cancelDiscoverRun(activeRun.id);
      setActiveRun(snapshot);
      setHistoryKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop discover');
    } finally {
      setStopping(false);
    }
  }

  const busy =
    starting ||
    activeRun?.status === 'running' ||
    activeRun?.status === 'cancelling';
  const canStop = activeRun?.status === 'running' && !stopping;

  return (
    <div className="ops-page">
      <header className="ops-page-header">
        <h2 className="import-title">Discover</h2>
        <p className="import-help">
          Pull new eligible jobs from every board source. Autopilot stays
          CLI-only: <code>npm run jobs:auto-apply</code>.
        </p>
      </header>

      <section className="ops-setup-panel">
        <LocationModePicker
          value={locationMode}
          disabled={busy}
          onChange={setLocationMode}
        />

        <div className="ops-setup-row">
          <div className="ops-field">
            <label className="ops-field-label" htmlFor="discover-limit">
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
            <p className="ops-field-hint muted">
              Stop once this many new jobs are inserted.
            </p>
          </div>

          <div className="ops-actions">
            <button
              type="button"
              className="primary ops-start-btn"
              disabled={busy || limit < 1}
              onClick={() => void handleStart()}
            >
              {starting
                ? 'Starting…'
                : busy
                  ? 'Discovering…'
                  : 'Start discover'}
            </button>
            <button
              type="button"
              className="danger"
              disabled={!canStop}
              onClick={() => void handleStop()}
            >
              {activeRun?.status === 'cancelling' || stopping
                ? 'Stopping…'
                : 'Stop'}
            </button>
          </div>
        </div>
      </section>

      {error ? <div className="error">{error}</div> : null}

      <RecentDiscoverRuns key={historyKey} targetLimit={targetLimit} />
    </div>
  );
}
