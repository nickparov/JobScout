import { useCallback, useEffect, useState } from "react";
import {
  addExternalSubmissions,
  decreaseExternalSubmissions,
  fetchSubmittedPeriod,
  type StatsGrain,
  type SubmittedPeriodStats,
} from "../../api";
import { OutsideSubmissionsAdjust } from "./components/OutsideSubmissionsAdjust";
import {
  formatPeriodLabel,
  shiftPeriodAnchor,
} from "./periodNavigation";
import { weeklyDaySummary } from "./weeklySummary";

const GRAINS: StatsGrain[] = ["day", "week", "month"];

export function StatsPage() {
  const [grain, setGrain] = useState<StatsGrain>("week");
  const [anchor, setAnchor] = useState<string | null>(null);
  const [data, setData] = useState<SubmittedPeriodStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);

  // Load period stats; omit anchor so the server defaults to Chicago today.
  const load = useCallback(
    async (nextGrain: StatsGrain, nextAnchor: string | null) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchSubmittedPeriod({
          grain: nextGrain,
          ...(nextAnchor ? { anchor: nextAnchor } : {}),
        });
        setData(result);
        setAnchor(result.anchor);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load stats");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void load("week", null);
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
      await load(grain, anchor);
    } catch (err) {
      setUpdateError(
        err instanceof Error ? err.message : "Failed to update submissions"
      );
    } finally {
      setUpdating(false);
    }
  }

  function changeGrain(next: StatsGrain) {
    setGrain(next);
    void load(next, anchor);
  }

  function step(direction: -1 | 1) {
    if (!anchor || !data) return;
    const nextAnchor = shiftPeriodAnchor(
      grain,
      anchor,
      direction,
      data.today
    );
    setAnchor(nextAnchor);
    void load(grain, nextAnchor);
  }

  function goToday() {
    setAnchor(null);
    void load(grain, null);
  }

  const chartMax = data ? Math.max(1, ...data.days.map((d) => d.count)) : 1;
  const summary = data ? weeklyDaySummary(data.days) : null;
  const externalToday = data?.externalToday ?? 0;

  return (
    <div className="stats-page">
      <header className="stats-page-header">
        <div className="page-heading-row">
          <h2 className="page-heading import-title">{grainHeading(grain)}</h2>
          <button
            type="button"
            className="ghost"
            onClick={() => void load(grain, anchor)}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
        <p className="import-help">
          Daily total of board jobs marked <strong>SUBMITTED</strong> plus
          applications you logged as submitted outside JobScout. Browse by day,
          rolling week, or calendar month (America/Chicago).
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
          <div className="stats-period-nav">
            <div
              className="stats-grain-toggle"
              role="group"
              aria-label="Period grain"
            >
              {GRAINS.map((g) => (
                <button
                  key={g}
                  type="button"
                  className={g === grain ? "primary" : "ghost"}
                  disabled={loading}
                  onClick={() => changeGrain(g)}
                >
                  {grainLabel(g)}
                </button>
              ))}
            </div>
            <div className="stats-period-stepper">
              <button
                type="button"
                className="ghost"
                disabled={loading}
                onClick={() => step(-1)}
                aria-label="Previous period"
              >
                Prev
              </button>
              <span className="stats-period-label">
                {formatPeriodLabel(data.from, data.to)}
              </span>
              <button
                type="button"
                className="ghost"
                disabled={loading}
                onClick={() => step(1)}
                aria-label="Next period"
              >
                Next
              </button>
              <button
                type="button"
                className="ghost"
                disabled={loading}
                onClick={goToday}
              >
                Today
              </button>
            </div>
          </div>

          <div
            className="bar-chart"
            role="img"
            aria-label="Submitted applications by day, board and outside stacked"
          >
            {data.days.map((day) => {
              const board = day.count - day.external;
              const boardPct = Math.round((board / chartMax) * 100);
              const externalPct = Math.round((day.external / chartMax) * 100);
              const label = day.date.slice(5);
              return (
                <div key={day.date} className="bar-col">
                  <div className="bar-value">{day.count}</div>
                  <div className="bar-track">
                    {board > 0 ? (
                      <div
                        className={`bar-fill bar-fill--board${day.external === 0 ? " bar-fill--top" : ""}`}
                        style={{ height: `${boardPct}%` }}
                        data-tip={`Board: ${board}`}
                        tabIndex={0}
                      />
                    ) : null}
                    {day.external > 0 ? (
                      <div
                        className="bar-fill bar-fill--external bar-fill--top"
                        style={{ height: `${externalPct}%` }}
                        data-tip={`Outside: ${day.external}`}
                        tabIndex={0}
                      />
                    ) : null}
                  </div>
                  <div className="bar-label">{label}</div>
                </div>
              );
            })}
          </div>
          <ul className="stats-chart-legend" aria-label="Chart legend">
            <li>
              <span className="stats-chart-swatch stats-chart-swatch--board" />
              Board
            </li>
            <li>
              <span className="stats-chart-swatch stats-chart-swatch--external" />
              Outside
            </li>
          </ul>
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

function grainLabel(grain: StatsGrain): string {
  if (grain === "day") return "Day";
  if (grain === "week") return "Week";
  return "Month";
}

function grainHeading(grain: StatsGrain): string {
  if (grain === "day") return "Submitted by day";
  if (grain === "month") return "Submitted this month";
  return "Submitted this week";
}
