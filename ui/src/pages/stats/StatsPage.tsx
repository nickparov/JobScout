import { useCallback, useEffect, useState } from 'react';
import {
  addExternalSubmissions,
  fetchSubmittedWeekly,
  type SubmittedWeeklyStats,
} from '../../api';

export function StatsPage() {
  const [data, setData] = useState<SubmittedWeeklyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [externalCount, setExternalCount] = useState(1);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchSubmittedWeekly());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stats');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddExternal() {
    setUpdating(true);
    setUpdateError(null);
    try {
      await addExternalSubmissions(externalCount);
      setExternalCount(1);
      await load();
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : 'Failed to update submissions'
      );
    } finally {
      setUpdating(false);
    }
  }

  const max = data
    ? Math.max(1, ...data.days.map((d) => d.count))
    : 1;
  const total = data?.days.reduce((sum, d) => sum + d.count, 0) ?? 0;

  return (
    <div className="stats-page">
      <div className="page-heading-row">
        <h2 className="page-heading import-title">Submitted this week</h2>
        <button type="button" className="ghost" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>
      <p className="import-help">
        Count of jobs marked <strong>SUBMITTED</strong> by day (using last status update
        time), plus applications you logged as submitted outside JobScout. Last 7 local
        calendar days.
      </p>

      <form
        className="stats-external-form"
        onSubmit={(e) => {
          e.preventDefault();
          void handleAddExternal();
        }}
      >
        <label className="ops-label" htmlFor="external-submissions">
          Applications submitted outside the app (adds to today)
        </label>
        <div className="stats-external-row">
          <input
            id="external-submissions"
            type="number"
            min={1}
            max={500}
            value={externalCount}
            disabled={updating}
            onChange={(e) =>
              setExternalCount(Math.max(1, Number(e.target.value) || 1))
            }
          />
          <button
            type="submit"
            className="primary"
            disabled={updating || externalCount < 1}
          >
            {updating ? 'Updating…' : 'Update'}
          </button>
        </div>
        {updateError ? <div className="error">{updateError}</div> : null}
      </form>

      {error ? <div className="error">{error}</div> : null}
      {loading && !data ? <p className="muted">Loading…</p> : null}

      {data ? (
        <>
          <p className="stats-total">
            Total this week: <strong>{total}</strong>
          </p>
          <div className="bar-chart" role="img" aria-label="Submitted applications by day">
            {data.days.map((day) => {
              const heightPct = Math.round((day.count / max) * 100);
              const label = day.date.slice(5);
              return (
                <div key={day.date} className="bar-col">
                  <div className="bar-value">{day.count}</div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ height: `${heightPct}%` }}
                      title={`${day.date}: ${day.count}`}
                    />
                  </div>
                  <div className="bar-label">{label}</div>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
