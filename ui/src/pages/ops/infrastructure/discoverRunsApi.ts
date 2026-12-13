import {
  fetchDiscoverRun,
  fetchDiscoverRunJobs,
  fetchDiscoverRuns,
  type DiscoverRunInsertedJob,
  type DiscoverRunSnapshot,
  type DiscoverRunSummary,
} from '../../../api';

export type {
  DiscoverRunInsertedJob,
  DiscoverRunSnapshot,
  DiscoverRunSummary,
};

export async function loadDiscoverRunList(
  limit = 50
): Promise<DiscoverRunSummary[]> {
  const { runs } = await fetchDiscoverRuns(limit);
  return runs;
}

export function loadDiscoverRunDetail(
  id: string
): Promise<DiscoverRunSnapshot> {
  return fetchDiscoverRun(id);
}

export async function loadDiscoverRunInsertedJobs(
  runId: string
): Promise<DiscoverRunInsertedJob[]> {
  const { items } = await fetchDiscoverRunJobs(runId);
  return items;
}
