import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import type { IExternalSubmissionStatsStore } from '../application/ports/IExternalSubmissionStatsStore.js';
import { AddExternalSubmissions } from '../application/use-cases/AddExternalSubmissions.js';
import { DecreaseExternalSubmissions } from '../application/use-cases/DecreaseExternalSubmissions.js';
import { GetSubmittedPeriodStats } from '../application/use-cases/GetSubmittedPeriodStats.js';
import { GetSubmittedWeeklyStats } from '../application/use-cases/GetSubmittedWeeklyStats.js';
import { SequelizeExternalSubmissionStatsStore } from '../infrastructure/persistence/SequelizeExternalSubmissionStatsStore.js';

export interface StatsStack {
  externalSubmissionStore: IExternalSubmissionStatsStore;
  getSubmittedPeriodStats: GetSubmittedPeriodStats;
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  addExternalSubmissions: AddExternalSubmissions;
  decreaseExternalSubmissions: DecreaseExternalSubmissions;
}

export function createStatsStack(jobRepository: IJobRepository): StatsStack {
  const externalSubmissionStore = new SequelizeExternalSubmissionStatsStore();
  const getSubmittedPeriodStats = new GetSubmittedPeriodStats(
    jobRepository,
    externalSubmissionStore
  );
  return {
    externalSubmissionStore,
    getSubmittedPeriodStats,
    getSubmittedWeeklyStats: new GetSubmittedWeeklyStats(
      getSubmittedPeriodStats
    ),
    addExternalSubmissions: new AddExternalSubmissions(externalSubmissionStore),
    decreaseExternalSubmissions: new DecreaseExternalSubmissions(
      externalSubmissionStore
    ),
  };
}
