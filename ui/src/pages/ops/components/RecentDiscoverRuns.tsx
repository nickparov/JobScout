import { RunHistoryLayout } from '../../../components/runHistory/RunHistoryLayout';
import { useRecentDiscoverRuns } from '../hooks/useRecentDiscoverRuns/useRecentDiscoverRuns';
import { DiscoverRunDetails } from './DiscoverRunDetails';
import { DiscoverRunInsertedJobs } from './DiscoverRunInsertedJobs';
import { DiscoverRunList } from './DiscoverRunList';

type RecentDiscoverRunsProps = {
  targetLimit?: number;
};

/** Recent discover runs: pick one in the list and inspect its activity log. */
export function RecentDiscoverRuns({ targetLimit }: RecentDiscoverRunsProps) {
  const { runs, selectedId, visibleDetail, loadStatus, selectRun, refresh } =
    useRecentDiscoverRuns();
  const isLoading = loadStatus.status === 'loading';
  const selectedStatus =
    visibleDetail?.status ??
    runs.find((run) => run.id === selectedId)?.status;
  const insertedJobsLive =
    selectedStatus === 'running' || selectedStatus === 'cancelling';

  return (
    <section className="run-history">
      <header className="run-history-header">
        <div>
          <h3 className="run-history-title">Recent discover runs</h3>
          <p className="run-history-help">
            Live and past board pulls with activity timelines. Select a run to
            inspect log lines.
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
          <DiscoverRunList
            runs={runs}
            selectedId={selectedId}
            onSelect={selectRun}
          />
        }
        main={
          visibleDetail ? (
            <DiscoverRunDetails
              key={selectedId}
              detail={visibleDetail}
              targetLimit={targetLimit}
            />
          ) : selectedId && loadStatus.status !== 'error' ? (
            <p className="muted">Loading…</p>
          ) : isLoading ? (
            <p className="muted">Loading…</p>
          ) : (
            <p className="muted">Select a run to inspect its timeline.</p>
          )
        }
      />

      {selectedId ? (
        <DiscoverRunInsertedJobs
          runId={selectedId}
          isLive={Boolean(insertedJobsLive)}
        />
      ) : null}
    </section>
  );
}
