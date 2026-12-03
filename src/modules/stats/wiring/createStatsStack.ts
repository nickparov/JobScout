import type { IJobRepository } from '../../../platform/job-kernel/application/ports/IJobRepository.js';
import type { IExternalSubmissionStatsStore } from '../application/ports/IExternalSubmissionStatsStore.js';
import { AddExternalSubmissions } from '../application/use-cases/AddExternalSubmissions.js';
import { GetSubmittedWeeklyStats } from '../application/use-cases/GetSubmittedWeeklyStats.js';
import { SequelizeExternalSubmissionStatsStore } from '../infrastructure/persistence/SequelizeExternalSubmissionStatsStore.js';

export interface StatsStack {
  externalSubmissionStore: IExternalSubmissionStatsStore;
  getSubmittedWeeklyStats: GetSubmittedWeeklyStats;
  addExternalSubmissions: AddExternalSubmissions;
}

export function createStatsStack(jobRepository: IJobRepository): StatsStack {
  const externalSubmissionStore = new SequelizeExternalSubmissionStatsStore();
  return {
    externalSubmissionStore,
    getSubmittedWeeklyStats: new GetSubmittedWeeklyStats(
      jobRepository,
      externalSubmissionStore
    ),
    addExternalSubmissions: new AddExternalSubmissions(externalSubmissionStore),
  };
}
