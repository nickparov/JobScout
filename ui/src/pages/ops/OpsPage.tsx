import { useEffect, useRef, useState } from 'react';
import {
  cancelDiscoverRun,
  fetchActiveDiscoverRun,
  fetchAgentDiscoverDefaults,
  fetchDiscoverRun,
  startAgentDiscoverRun,
  startDiscoverRun,
  type AgentDiscoverDefaults,
  type DiscoverRunSnapshot,
  type LocationScope,
  type WorkplaceType,
} from '../../api';

const WORKPLACE_OPTIONS: WorkplaceType[] = ['ONSITE', 'HYBRID', 'REMOTE'];
const LOCATION_SCOPE_OPTIONS: { value: LocationScope; label: string }[] = [
  {
    value: 'CHICAGO_METRO',
    label: 'Chicago metro (onsite/hybrid/local remote)',
  },
  {
    value: 'CHICAGO_PLUS_US_REMOTE',
    label: 'Chicago + US remote',
  },
  {
    value: 'US_REMOTE_HYBRID',
    label: 'US remote + hybrid (incl. non-Chicago hybrid)',
  },
];

const POLL_MS = 1000;
const LOG_LINES = 50;
const AGENT_RUN_KEY = 'jobscout.ops.agentRunId';
const DISCOVER_RUN_KEY = 'jobscout.ops.discoverRunId';

function elapsedLabel(startedAt: string, finishedAt?: string): string {
  const end = finishedAt ? new Date(finishedAt).getTime() : Date.now();
  const ms = Math.max(0, end - new Date(startedAt).getTime());
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function OpsPage() {
  const [limit, setLimit] = useState(50);
  const [run, setRun] = useState<DiscoverRunSnapshot | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const runId = run?.id;

  const [agentDefaults, setAgentDefaults] = useState<AgentDiscoverDefaults | null>(
    null
  );
  const [agentForm, setAgentForm] = useState({
    targetNewActionableJobs: 100,
    maxAgentSteps: 75,
    maxDurationMs: 600_000,
    maxWebSearchCalls: 25,
    maxSourceCalls: 20,
    maxPageInspections: 150,
    maxFitEvaluations: 100,
    maxRegistrationBatchSize: 10,
    maxConcurrentReads: 3,
    maxUnproductiveSearches: 5,
    maxEstimatedCostUsd: 3,
    objective: '',
    dryRun: false,
    workplaceTypes: ['ONSITE', 'HYBRID', 'REMOTE'] as WorkplaceType[],
    locationScope: 'CHICAGO_METRO' as LocationScope,
  });
  const [agentRun, setAgentRun] = useState<DiscoverRunSnapshot | null>(null);
  const [agentStarting, setAgentStarting] = useState(false);
  const [agentCancelling, setAgentCancelling] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const agentLogRef = useRef<HTMLPreElement>(null);
  const agentRunId = agentRun?.id;

  useEffect(() => {
    void fetchAgentDiscoverDefaults()
      .then((defaults) => {
        setAgentDefaults(defaults);
        setAgentForm((prev) => ({
          ...prev,
          targetNewActionableJobs: defaults.targetNewActionableJobs,
          maxAgentSteps: defaults.maxAgentSteps,
          maxDurationMs: defaults.maxDurationMs,
          maxWebSearchCalls: defaults.maxWebSearchCalls,
          maxSourceCalls: defaults.maxSourceCalls,
          maxPageInspections: defaults.maxPageInspections,
          maxFitEvaluations: defaults.maxFitEvaluations,
          maxRegistrationBatchSize: defaults.maxRegistrationBatchSize,
          maxConcurrentReads: defaults.maxConcurrentReads,
          maxUnproductiveSearches: defaults.maxUnproductiveSearches,
          maxEstimatedCostUsd: defaults.maxEstimatedCostUsd,
          dryRun: defaults.dryRun,
          objective: defaults.objective ?? '',
          workplaceTypes:
            defaults.workplaceTypes?.length > 0
              ? defaults.workplaceTypes
              : ['ONSITE', 'HYBRID', 'REMOTE'],
          locationScope: defaults.locationScope ?? 'CHICAGO_METRO',
        }));
      })
      .catch(() => {
        /* defaults stay local */
      });

    void fetchActiveDiscoverRun()
      .then((active) => {
        if (!active) return;
        if (active.type === 'discover-agent') setAgentRun(active);
        else setRun(active);
      })
      .catch(() => {
        const storedAgent = sessionStorage.getItem(AGENT_RUN_KEY);
        const storedDiscover = sessionStorage.getItem(DISCOVER_RUN_KEY);
        if (storedAgent) {
          void fetchDiscoverRun(storedAgent)
            .then(setAgentRun)
            .catch(() => sessionStorage.removeItem(AGENT_RUN_KEY));
        }
        if (storedDiscover) {
          void fetchDiscoverRun(storedDiscover)
            .then(setRun)
            .catch(() => sessionStorage.removeItem(DISCOVER_RUN_KEY));
        }
      });
  }, []);

  useEffect(() => {
    if (!runId || (run?.status !== 'running' && run?.status !== 'cancelling')) {
      return;
    }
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
    if (
      !agentRunId ||
      (agentRun?.status !== 'running' && agentRun?.status !== 'cancelling')
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchDiscoverRun(agentRunId)
        .then((next) => setAgentRun(next))
        .catch((err) =>
          setAgentError(err instanceof Error ? err.message : 'Poll failed')
        );
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [agentRunId, agentRun?.status]);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run?.log.length]);

  useEffect(() => {
    const el = agentLogRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [agentRun?.log.length]);

  async function handleStart() {
    setStarting(true);
    setError(null);
    try {
      const { id } = await startDiscoverRun(limit);
      sessionStorage.setItem(DISCOVER_RUN_KEY, id);
      const snapshot = await fetchDiscoverRun(id);
      setRun(snapshot);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start discover');
    } finally {
      setStarting(false);
    }
  }

  function toggleWorkplace(type: WorkplaceType) {
    setAgentForm((prev) => {
      const has = prev.workplaceTypes.includes(type);
      if (has && prev.workplaceTypes.length === 1) return prev;
      return {
        ...prev,
        workplaceTypes: has
          ? prev.workplaceTypes.filter((t) => t !== type)
          : [...prev.workplaceTypes, type],
      };
    });
  }

  async function handleAgentStart() {
    setAgentStarting(true);
    setAgentError(null);
    try {
      const { id } = await startAgentDiscoverRun({
        ...agentForm,
        objective: agentForm.objective.trim() || undefined,
        workplaceTypes: agentForm.workplaceTypes,
        locationScope: agentForm.locationScope,
      });
      sessionStorage.setItem(AGENT_RUN_KEY, id);
      const snapshot = await fetchDiscoverRun(id);
      setAgentRun(snapshot);
    } catch (err) {
      setAgentError(
        err instanceof Error ? err.message : 'Failed to start agent discover'
      );
    } finally {
      setAgentStarting(false);
    }
  }

  async function handleAgentCancel() {
    if (!agentRunId) return;
    setAgentCancelling(true);
    setAgentError(null);
    try {
      const snapshot = await cancelDiscoverRun(agentRunId);
      setAgentRun(snapshot);
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'Cancel failed');
    } finally {
      setAgentCancelling(false);
    }
  }

  const busy = starting || run?.status === 'running' || run?.status === 'cancelling';
  const agentBusy =
    agentStarting ||
    agentRun?.status === 'running' ||
    agentRun?.status === 'cancelling';
  const agentRunning = agentRun?.status === 'running';
  const agentLog = (agentRun?.log ?? []).slice(-LOG_LINES);

  function setNum<K extends keyof typeof agentForm>(
    key: K,
    value: number
  ): void {
    setAgentForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <div className="ops-page">
      <h2 className="import-title">Operations</h2>
      <p className="import-help">
        Run multi-source discovery from the UI. Autopilot stays CLI-only:{' '}
        <code>npm run jobs:auto-apply</code>.
      </p>

      <section className="ops-section">
        <h3 className="ops-section-title">Deterministic Discover</h3>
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
            disabled={busy || agentBusy}
            onChange={(e) => setLimit(Number(e.target.value) || 1)}
          />
          <button
            type="button"
            className="primary"
            disabled={busy || agentBusy || limit < 1}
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
      </section>

      <section
        className={`ops-section ops-agent-panel${agentRunning ? ' is-running' : ''}`}
      >
        <h3 className="ops-section-title">Agentic Job Discovery</h3>
        <p className="import-help">
          Live web search + adapters + career fit evaluation. Fit thresholds live
          in <code>config/agentFitScoring.json</code>. Dry run still incurs API
          charges; cost budget is an estimate.
          {agentDefaults && !agentDefaults.llmConfigured
            ? ' OPENAI_API_KEY is not configured on the API server.'
            : ''}
        </p>

        <div className="ops-form ops-form-grid">
          <label className="ops-label" htmlFor="agent-target">
            Target PENDING jobs
          </label>
          <input
            id="agent-target"
            type="number"
            min={1}
            max={500}
            disabled={agentBusy || busy}
            value={agentForm.targetNewActionableJobs}
            onChange={(e) =>
              setNum('targetNewActionableJobs', Number(e.target.value) || 1)
            }
          />

          <label className="ops-label" htmlFor="agent-objective">
            Custom objective
          </label>
          <input
            id="agent-objective"
            type="text"
            disabled={agentBusy || busy}
            value={agentForm.objective}
            placeholder="Optional; cannot override hard filters"
            onChange={(e) =>
              setAgentForm((prev) => ({ ...prev, objective: e.target.value }))
            }
          />

          <span className="ops-label">Workplace types</span>
          <div className="ops-check-row">
            {WORKPLACE_OPTIONS.map((type) => (
              <label key={type} className="ops-check">
                <input
                  type="checkbox"
                  disabled={agentBusy || busy}
                  checked={agentForm.workplaceTypes.includes(type)}
                  onChange={() => toggleWorkplace(type)}
                />
                {type}
              </label>
            ))}
          </div>

          <label className="ops-label" htmlFor="agent-location-scope">
            Geography scope
          </label>
          <select
            id="agent-location-scope"
            disabled={agentBusy || busy}
            value={agentForm.locationScope}
            onChange={(e) =>
              setAgentForm((prev) => ({
                ...prev,
                locationScope: e.target.value as LocationScope,
              }))
            }
          >
            {LOCATION_SCOPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <p className="import-help ops-span-2">
            Chicago scopes keep hybrid/onsite in metro. US remote + hybrid also
            accepts non-Chicago US hybrid (e.g. NYC). Filters enforce the selected
            scope.
          </p>

          <label className="ops-check">
            <input
              type="checkbox"
              disabled={agentBusy || busy}
              checked={agentForm.dryRun}
              onChange={(e) =>
                setAgentForm((prev) => ({ ...prev, dryRun: e.target.checked }))
              }
            />
            Dry run (no DB writes; API cost still applies)
          </label>
        </div>

        <details className="ops-advanced">
          <summary>Advanced limits</summary>
          <div className="ops-form ops-form-grid">
            <label className="ops-label" htmlFor="agent-steps">
              Max steps
            </label>
            <input
              id="agent-steps"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxAgentSteps}
              onChange={(e) =>
                setNum('maxAgentSteps', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-minutes">
              Max minutes
            </label>
            <input
              id="agent-minutes"
              type="number"
              disabled={agentBusy || busy}
              value={Math.round(agentForm.maxDurationMs / 60_000)}
              onChange={(e) =>
                setNum(
                  'maxDurationMs',
                  Math.max(1, Number(e.target.value) || 1) * 60_000
                )
              }
            />
            <label className="ops-label" htmlFor="agent-web">
              Max web searches
            </label>
            <input
              id="agent-web"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxWebSearchCalls}
              onChange={(e) =>
                setNum('maxWebSearchCalls', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-sources">
              Max source calls
            </label>
            <input
              id="agent-sources"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxSourceCalls}
              onChange={(e) =>
                setNum('maxSourceCalls', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-pages">
              Max page inspections
            </label>
            <input
              id="agent-pages"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxPageInspections}
              onChange={(e) =>
                setNum('maxPageInspections', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-fit">
              Max fit evaluations
            </label>
            <input
              id="agent-fit"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxFitEvaluations}
              onChange={(e) =>
                setNum('maxFitEvaluations', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-batch">
              Max registration batch
            </label>
            <input
              id="agent-batch"
              type="number"
              disabled={agentBusy || busy}
              value={agentForm.maxRegistrationBatchSize}
              onChange={(e) =>
                setNum('maxRegistrationBatchSize', Number(e.target.value) || 1)
              }
            />
            <label className="ops-label" htmlFor="agent-cost">
              Est. cost budget (USD)
            </label>
            <input
              id="agent-cost"
              type="number"
              step="0.1"
              disabled={agentBusy || busy}
              value={agentForm.maxEstimatedCostUsd}
              onChange={(e) =>
                setNum('maxEstimatedCostUsd', Number(e.target.value) || 0.1)
              }
            />
          </div>
        </details>

        <div className="ops-form">
          <button
            type="button"
            className={`primary${agentBusy ? ' is-busy' : ''}`}
            disabled={
              agentBusy ||
              busy ||
              (agentDefaults != null && !agentDefaults.llmConfigured)
            }
            onClick={() => void handleAgentStart()}
          >
            <span className={agentBusy ? 'ops-btn-spinner' : undefined}>
              {agentBusy ? 'Agent running…' : 'Start agent discovery'}
            </span>
          </button>
          <button
            type="button"
            className="danger"
            disabled={!agentRunId || !agentBusy || agentCancelling}
            onClick={() => void handleAgentCancel()}
          >
            {agentCancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        </div>

        {agentError ? <div className="error">{agentError}</div> : null}

        {agentRunning ? <div className="ops-shimmer" aria-hidden="true" /> : null}

        {agentRun ? (
          <div className="ops-progress">
            <div className="ops-status-row">
              <span
                className={`status status-${agentRun.status}${
                  agentRunning ? ' status-pulse' : ''
                }`}
              >
                {agentRun.status}
              </span>
              <span className="muted">
                {elapsedLabel(agentRun.startedAt, agentRun.finishedAt)}
                {' · '}
                PENDING{' '}
                {agentRun.dryRun
                  ? (agentRun.counters.wouldInsert ?? 0)
                  : (agentRun.counters.pendingInserted ??
                    agentRun.counters.inserted)}
                {' / '}
                {typeof agentRun.config?.targetNewActionableJobs === 'number'
                  ? agentRun.config.targetNewActionableJobs
                  : agentForm.targetNewActionableJobs}
                {' · review '}
                {agentRun.dryRun
                  ? (agentRun.counters.wouldReview ?? 0)
                  : (agentRun.counters.needsReview ?? 0)}
                {' · skipped '}
                {agentRun.dryRun
                  ? (agentRun.counters.wouldSkip ?? 0)
                  : (agentRun.counters.skipped ?? 0)}
                {agentRun.counters.estimatedCostUsd != null
                  ? ` · ~$${agentRun.counters.estimatedCostUsd}`
                  : ''}
                {agentRun.resultStatus ? ` · ${agentRun.resultStatus}` : ''}
              </span>
            </div>

            <div className="ops-agent-log-window">
              <div className="ops-agent-log-header">
                <span>Agent log</span>
                {agentRunning ? (
                  <span className="ops-live-dot" title="Live" />
                ) : null}
                <span className="muted">last {LOG_LINES} lines</span>
              </div>
              <pre className="ops-log ops-agent-log" ref={agentLogRef}>
                {agentLog.join('\n') || 'Waiting for agent output…'}
              </pre>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
