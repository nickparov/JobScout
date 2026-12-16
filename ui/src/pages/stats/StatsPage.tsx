import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  statsRepository,
  type StatsGrain,
} from "../../infrastructure/StatsRepository";
import { OutsideSubmissionsAdjust } from "./components/OutsideSubmissionsAdjust";
import {
  formatPeriodLabel,
  shiftPeriodAnchor,
} from "./periodNavigation";
import { weeklyDaySummary } from "./weeklySummary";

const GRAINS: StatsGrain[] = ["day", "week", "month"];

export function StatsPage() {
  const queryClient = useQueryClient();
  const [grain, setGrain] = useState<StatsGrain>("week");
  const [anchor, setAnchor] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);

  const statsQuery = useQuery({
    queryKey: ["stats", "submitted", grain, anchor],
    queryFn: () =>
      statsRepository.getSubmittedPeriod({
        grain,
        ...(anchor ? { anchor } : {}),
      }),
  });

  const data = statsQuery.data ?? null;

  // Server defaults anchor to Chicago today on first load; keep UI in sync.
  useEffect(() => {
    if (data?.anchor && anchor === null) {
      setAnchor(data.anchor);
    }
  }, [data?.anchor, anchor]);

  const adjustMutation = useMutation({
    mutationFn: (direction: "add" | "remove") =>
      statsRepository.adjustExternal(
        amount,
        direction === "add" ? "increase" : "decrease"
      ),
    onSuccess: () => {
      setAmount(1);
      void queryClient.invalidateQueries({ queryKey: ["stats", "submitted"] });
    },
  });

  const loading = statsQuery.isLoading || statsQuery.isFetching;

  function changeGrain(next: StatsGrain) {
    setGrain(next);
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
  }

  function goToday() {
    setAnchor(null);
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
            onClick={() => {
              void queryClient.invalidateQueries({
                queryKey: ["stats", "submitted"],
              });
            }}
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
        updating={adjustMutation.isPending}
        onAmountChange={setAmount}
        onAdd={() => adjustMutation.mutate("add")}
        onRemove={() => adjustMutation.mutate("remove")}
      />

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
