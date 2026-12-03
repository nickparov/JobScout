import { useEffect, useRef, useState } from "react";
import {
  fetchActiveDiscoverRun,
  fetchDiscoverRun,
  startDiscoverRun,
  type DiscoveryLocationMode,
  type DiscoverRunSnapshot,
} from "../../api";

const POLL_MS = 1000;
const DISCOVER_RUN_KEY = "jobscout.ops.discoverRunId";
const LOCATION_MODE_KEY = "jobscout.ops.locationMode";

const LOCATION_MODE_OPTIONS: Array<{
  value: DiscoveryLocationMode;
  label: string;
}> = [
  { value: "CHICAGO", label: "Chicago aimed" },
  { value: "US_REMOTE", label: "US remote roles only" },
  { value: "US_HYBRID", label: "Hybrid US roles only" },
];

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

export function OpsPage() {
  const [limit, setLimit] = useState(50);
  const [locationMode, setLocationMode] = useState<DiscoveryLocationMode>(
    readStoredLocationMode
  );
  const [run, setRun] = useState<DiscoverRunSnapshot | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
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

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run?.log.length]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startDiscoverRun(limit, locationMode);
      sessionStorage.setItem(DISCOVER_RUN_KEY, id);
      const snapshot = await fetchDiscoverRun(id);
      setRun(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start discover");
    } finally {
      setStarting(false);
    }
  }

  const busy =
    starting || run?.status === "running" || run?.status === "cancelling";

  return (
    <div className="ops-page">
      <h2 className="import-title">Operations</h2>
      <p className="import-help">
        Run multi-source discovery from the UI. Autopilot stays CLI-only:{" "}
        <code>npm run jobs:auto-apply</code>.
      </p>

      <section className="ops-section">
        <h3 className="ops-section-title">Discover</h3>
        <div className="ops-form">
          <label className="ops-label" htmlFor="discover-location-mode">
            Location mode
          </label>
          <select
            id="discover-location-mode"
            value={locationMode}
            disabled={busy}
            onChange={(e) =>
              setLocationMode(e.target.value as DiscoveryLocationMode)
            }
          >
            {LOCATION_MODE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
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
            {busy ? "Discovering…" : "Start Discover"}
          </button>
        </div>

        {error ? <div className="error">{error}</div> : null}

        {run ? (
          <div className="ops-progress">
            <div className="ops-status-row">
              <span className={`status status-${run.status}`}>
                {run.status}
              </span>
              <span className="muted">
                inserted {run.counters.inserted}
                {run.resultStatus ? ` · ${run.resultStatus}` : ""}
              </span>
            </div>
            <pre className="ops-log" ref={logRef}>
              {run.log.join("\n")}
            </pre>
          </div>
        ) : null}
      </section>
    </div>
  );
}
