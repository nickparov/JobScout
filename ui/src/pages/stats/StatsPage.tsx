import { useCallback, useEffect, useState } from "react";
import {
  addExternalSubmissions,
  decreaseExternalSubmissions,
  fetchSubmittedWeekly,
  type SubmittedWeeklyStats,
} from "../../api";
import { OutsideSubmissionsAdjust } from "./components/OutsideSubmissionsAdjust";
import { weeklyDaySummary } from "./weeklySummary";

export function StatsPage() {
  const [data, setData] = useState<SubmittedWeeklyStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchSubmittedWeekly());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stats");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAdjust(direction: "add" | "remove") {
    setUpdating(true);
    setUpdateError(null);
    try {
      if (direction === "add") {
        await addExternalSubmissions(amount);
      } else {
        await decreaseExternalSubmissions(amount);
      }
      setAmount(1);
      await load();
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to update submissions"
      );
    } finally {
      setUpdating(false);
    }
  }

  const chartMax = data ? Math.max(1, ...data.days.map((d) => d.count)) : 1;
  const summary = data ? weeklyDaySummary(data.days) : null;
  const externalToday = data?.days[data.days.length - 1]?.external ?? 0;

  return (
    <div className="stats-page">
      <header className="stats-page-header">
        <div className="page-heading-row">
          <h2 className="page-heading import-title">Submitted this week</h2>
          <button
            type="button"
            className="ghost"
            onClick={() => void load()}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
        <p className="import-help">
          Daily total of board jobs marked <strong>SUBMITTED</strong> plus
          applications you logged as submitted outside JobScout. Last 7 local
          calendar days.
        </p>
      </header>

      <OutsideSubmissionsAdjust
        amount={amount}
        externalToday={externalToday}
        updating={updating}
        error={updateError}
        onAmountChange={setAmount}
        onAdd={() => void handleAdjust("add")}
        onRemove={() => void handleAdjust("remove")}
      />

      {error ? <div className="error">{error}</div> : null}
      {loading && !data ? <p className="muted">Loading…</p> : null}

      {data && summary ? (
        <section className="stats-chart-panel">
          <div
            className="bar-chart"
            role="img"
            aria-label="Submitted applications by day"
          >
            {data.days.map((day) => {
              const heightPct = Math.round((day.count / chartMax) * 100);
              const label = day.date.slice(5);
              return (
                <div key={day.date} className="bar-col">
                  <div className="bar-value">{day.count}</div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{ height: `${heightPct}%` }}
                      title={`${day.date}: ${day.count} total (${day.external} outside)`}
                    />
                  </div>
                  <div className="bar-label">{label}</div>
                </div>
              );
            })}
          </div>
          <dl className="stats-summary">
            <div className="stats-summary-item">
              <dt>Total</dt>
              <dd>{summary.total}</dd>
            </div>
            <div className="stats-summary-item">
              <dt>Median</dt>
              <dd>{formatStat(summary.median)}</dd>
            </div>
            <div className="stats-summary-item">
              <dt>Avg</dt>
              <dd>{summary.average.toFixed(1)}</dd>
            </div>
            <div className="stats-summary-item">
              <dt>Min</dt>
              <dd>{summary.min}</dd>
            </div>
            <div className="stats-summary-item">
              <dt>Max</dt>
              <dd>{summary.max}</dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}

function formatStat(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
