const MIN_AMOUNT = 1;
const MAX_AMOUNT = 500;

type OutsideSubmissionsAdjustProps = {
  amount: number;
  externalToday: number;
  updating: boolean;
  error: string | null;
  onAmountChange: (amount: number) => void;
  onAdd: () => void;
  onRemove: () => void;
};

export function OutsideSubmissionsAdjust({
  amount,
  externalToday,
  updating,
  error,
  onAmountChange,
  onAdd,
  onRemove,
}: OutsideSubmissionsAdjustProps) {
  const canRemove = externalToday > 0 && !updating && amount >= MIN_AMOUNT;
  const canAdd = !updating && amount >= MIN_AMOUNT;

  function setClamped(next: number) {
    const n = Number.isFinite(next) ? Math.trunc(next) : MIN_AMOUNT;
    onAmountChange(Math.min(MAX_AMOUNT, Math.max(MIN_AMOUNT, n)));
  }

  return (
    <section className="stats-adjust-panel">
      <div className="stats-adjust-header">
        <h3 className="stats-adjust-title">Outside applications</h3>
        <p className="stats-adjust-meta muted">
          Logged outside today: <strong>{externalToday}</strong>
        </p>
      </div>
      <p className="stats-adjust-hint muted">
        Adjust today’s outside-app count without touching board SUBMITTED jobs.
      </p>

      <div className="stats-adjust-controls">
        <div className="stats-stepper" role="group" aria-label="Amount">
          <button
            type="button"
            className="ghost stats-stepper-btn"
            disabled={updating || amount <= MIN_AMOUNT}
            onClick={() => setClamped(amount - 1)}
            aria-label="Decrease amount"
          >
            −
          </button>
          <input
            id="external-submissions-amount"
            type="number"
            min={MIN_AMOUNT}
            max={MAX_AMOUNT}
            value={amount}
            disabled={updating}
            aria-label="Amount to add or remove"
            onChange={(e) => setClamped(Number(e.target.value) || MIN_AMOUNT)}
          />
          <button
            type="button"
            className="ghost stats-stepper-btn"
            disabled={updating || amount >= MAX_AMOUNT}
            onClick={() => setClamped(amount + 1)}
            aria-label="Increase amount"
          >
            +
          </button>
        </div>

        <div className="stats-adjust-actions">
          <button
            type="button"
            className="primary"
            disabled={!canAdd}
            onClick={onAdd}
          >
            {updating ? "Updating…" : "Add"}
          </button>
          <button
            type="button"
            className="danger"
            disabled={!canRemove}
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </div>

      {error ? <div className="error">{error}</div> : null}
    </section>
  );
}
