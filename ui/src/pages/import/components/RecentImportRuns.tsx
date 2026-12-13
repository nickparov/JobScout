import { RunHistoryLayout } from '../../../components/runHistory/RunHistoryLayout';
import { ImportRunDetails } from './ImportRunDetails';
import { ImportRunList } from './ImportRunList';
import { useRecentImportRuns } from '../hooks/useRecentImportRuns/useRecentImportRuns';

/** Recent JSON import runs: pick one in the list and inspect its timeline. */
export function RecentImportRuns() {
  const { runs, selectedId, visibleDetail, loadStatus, selectRun, refresh } =
    useRecentImportRuns();
  const isLoading = loadStatus.status === 'loading';

  return (
    <section className="run-history">
      <header className="run-history-header">
        <div>
          <h3 className="run-history-title">Recent imports</h3>
          <p className="run-history-help">
            Job-record uploads with parse/repair timelines. Select a run to
            inspect events.
          </p>
        </div>
        <button
          type="button"
          className="ghost"
          disabled={isLoading}
          onClick={() => {
            void refresh();
          }}
        >
          Refresh
        </button>
      </header>

      {loadStatus.status === 'error' ? (
        <div className="error">{loadStatus.message}</div>
      ) : null}

      <RunHistoryLayout
        sidebar={
          <ImportRunList
            runs={runs}
            selectedId={selectedId}
            onSelect={selectRun}
          />
        }
        main={
          visibleDetail ? (
            <ImportRunDetails key={selectedId} detail={visibleDetail} />
          ) : selectedId && loadStatus.status !== 'error' ? (
            <p className="muted">Loading…</p>
          ) : isLoading ? (
            <p className="muted">Loading…</p>
          ) : (
            <p className="muted">Select an upload to inspect its timeline.</p>
          )
        }
      />
    </section>
  );
}
