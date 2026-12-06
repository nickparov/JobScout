import { useEffect, useState } from "react";
import {
  cancelDiscoverRun,
  fetchActiveDiscoverRun,
  fetchDiscoverRun,
  startDiscoverRun,
  type DiscoveryLocationMode,
  type DiscoverRunSnapshot,
} from "../../api";
import { DiscoverRunPanel } from "./components/DiscoverRunPanel";
import { LocationModePicker } from "./components/LocationModePicker";

const POLL_MS = 1000;
const DISCOVER_RUN_KEY = "jobscout.ops.discoverRunId";
const LOCATION_MODE_KEY = "jobscout.ops.locationMode";
const TARGET_LIMIT_KEY = "jobscout.ops.discoverTargetLimit";

function readStoredLocationMode(): DiscoveryLocationMode {
  const stored = sessionStorage.getItem(LOCATION_MODE_KEY);
  if (
    stored === "CHICAGO" ||
    stored === "US_REMOTE" ||
    stored === "US_HYBRID"
  ) {
    return stored;
  }
  return "CHICAGO";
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
  const [run, setRun] = useState<DiscoverRunSnapshot | null>(null);
  const [targetLimit, setTargetLimit] = useState<number | undefined>(
    readStoredTargetLimit
  );
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runId = run?.id;

  useEffect(() => {
    void fetchActiveDiscoverRun()
      .then((active) => {
        if (active) setRun(active);
      })
      .catch(() => {
        const storedDiscover = sessionStorage.getItem(DISCOVER_RUN_KEY);
        if (storedDiscover) {
          void fetchDiscoverRun(storedDiscover)
            .then(setRun)
            .catch(() => sessionStorage.removeItem(DISCOVER_RUN_KEY));
        }
      });
  }, []);

  useEffect(() => {
    if (runId) sessionStorage.setItem(DISCOVER_RUN_KEY, runId);
  }, [runId]);

  useEffect(() => {
    sessionStorage.setItem(LOCATION_MODE_KEY, locationMode);
  }, [locationMode]);

  useEffect(() => {
    if (targetLimit !== undefined) {
      sessionStorage.setItem(TARGET_LIMIT_KEY, String(targetLimit));
    }
  }, [targetLimit]);

  useEffect(() => {
    if (!runId || (run?.status !== "running" && run?.status !== "cancelling")) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchDiscoverRun(runId)
        .then(setRun)
        .catch(() => {
          /* keep last snapshot */
        });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [runId, run?.status]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startDiscoverRun(limit, locationMode);
      sessionStorage.setItem(DISCOVER_RUN_KEY, id);
      setTargetLimit(limit);
      const snapshot = await fetchDiscoverRun(id);
      setRun(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start discover");
    } finally {
      setStarting(false);
    }
  }

  async function handleStop() {
    if (!runId || run?.status !== "running") return;
    setStopping(true);
    setError(null);
    try {
      const snapshot = await cancelDiscoverRun(runId);
      setRun(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop discover");
    } finally {
      setStopping(false);
    }
  }

  const busy =
    starting || run?.status === "running" || run?.status === "cancelling";
  const canStop = run?.status === "running" && !stopping;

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
                ? "Starting…"
                : busy
                  ? "Discovering…"
                  : "Start discover"}
            </button>
            <button
              type="button"
              className="danger"
              disabled={!canStop}
              onClick={() => void handleStop()}
            >
              {run?.status === "cancelling" || stopping ? "Stopping…" : "Stop"}
            </button>
          </div>
        </div>
      </section>

      {error ? <div className="error">{error}</div> : null}

      {run ? (
        <DiscoverRunPanel run={run} targetLimit={targetLimit} />
      ) : (
        <div className="ops-empty">
          <p className="ops-empty-title">No run yet</p>
          <p className="muted">
            Choose a location focus and start discover to watch live progress
            here.
          </p>
        </div>
      )}
    </div>
  );
}
