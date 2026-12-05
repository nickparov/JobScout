import type { Job, DiscoveredJob } from '../../../../platform/job-kernel/domain/entities/Job.js';
import type { JobStatus } from '../../../../platform/job-kernel/domain/enums/JobStatus.js';
import { computeJobStats, groupJobsByDay } from '../../../../platform/job-kernel/util/groupJobsByDay.js';
import type { DiscoveryResult } from '../../domain/types/DiscoveryResult.js';
import type { JobSearchCriteria } from '../../domain/types/JobSearchCriteria.js';

/** Presentational shape for auto-apply CLI summary (avoids importing autoApply). */
export interface AutoApplySummaryView {
  jobsNum: number;
  target: number;
  submitted: number;
  skipped: number;
  failed: number;
  attempted: number;
  creditsAvailableAtStart: number;
  creditsRemainingEstimate: number;
  limitations: string[];
  stoppedReason: string;
}

export class JobResultsPresenter {
  printDiscoveryHeader(
    criteria: JobSearchCriteria,
    adapterCount: number,
    sources: string[]
  ): void {
    console.log('Multi-source job discovery (no Simplify MCP).\n');
    console.log('Discovery:');
    console.log(`  Adapters:             ${adapterCount} (${sources.join(', ')})`);
    console.log(`  Keywords (${criteria.keywords.length}):`);
    for (const keyword of criteria.keywords) {
      console.log(`    - ${keyword}`);
    }
    console.log(`  Location:             ${criteria.location}`);
    console.log(`  Workplace types:      ${criteria.workplaceTypes.join(', ')}`);
    console.log(`  Location scope:       ${criteria.locationScope}`);
    console.log(
      `  Nationwide remote:    ${criteria.includeNationwideRemote ? 'yes' : 'no'}`
    );
    console.log(`  Target new jobs:      ${criteria.maxResults ?? 500}`);
    console.log(`  Max pages/query:      ${criteria.maxPagesPerQuery ?? 20}`);
    console.log('');
  }

  printJob(
    job: DiscoveredJob & { status?: JobStatus; filterReason?: string },
    index: number
  ): void {
    console.log(
      [
        `#${index}`,
        job.title,
        `@ ${job.company}`,
        job.location ? `| ${job.location}` : '',
        job.workplaceType ? `| ${job.workplaceType}` : '',
        job.status ? `| ${job.status}` : '',
      ]
        .filter(Boolean)
        .join(' ')
    );
    if (job.applicationUrl) {
      console.log(`    apply: ${job.applicationUrl}`);
    } else if (job.sourceUrl) {
      console.log(`    source: ${job.sourceUrl} (no external application URL)`);
    } else {
      console.log('    (no application URL)');
    }
    if (job.sponsorshipStatus) {
      console.log(`    sponsorship: ${job.sponsorshipStatus}`);
    }
  }

  printJobsTable(jobs: Job[]): void {
    if (jobs.length === 0) {
      console.log('No jobs found.');
      return;
    }
    console.table(
      jobs.map((job) => ({
        title: job.title,
        company: job.company,
        location: job.location ?? '',
        workplace: job.workplaceType ?? '',
        status: job.status,
        sponsorship: job.sponsorshipStatus ?? '',
        apply: job.applicationUrl ?? '',
      }))
    );
  }

  printSummary(result: DiscoveryResult): void {
    console.log('\nDISCOVERY SUMMARY\n');
    console.log(`Records retrieved:        ${String(result.recordsRetrieved).padStart(8)}`);
    console.log(`Duplicates:               ${String(result.duplicates).padStart(8)}`);
    console.log(`Filtered out:             ${String(result.filteredOut).padStart(8)}`);
    console.log(`Previously applied:       ${String(result.previouslyApplied).padStart(8)}`);
    console.log(`Unique eligible (new):    ${String(result.uniqueEligible).padStart(8)}`);
    console.log(`Inserted:                 ${String(result.inserted).padStart(8)}`);
    console.log(`Rediscovered:             ${String(result.rediscovered).padStart(8)}`);
    console.log(`Needs review:             ${String(result.needsReview).padStart(8)}`);
    console.log(`With application URL:     ${String(result.withApplicationUrl).padStart(8)}`);
    console.log(`Without application URL:  ${String(result.withoutApplicationUrl).padStart(8)}`);
    console.log(`\nRun status: ${result.runStatus}`);
    const sources = Object.entries(result.bySource ?? {});
    if (sources.length > 0) {
      console.log('\nBy source:');
      for (const [source, stats] of sources) {
        console.log(
          `  ${source}: retrieved=${stats.retrieved} inserted=${stats.inserted} rediscovered=${stats.rediscovered} duplicates=${stats.duplicates} errors=${stats.errors.length}`
        );
      }
    }
    if (result.limitations.length > 0) {
      console.log('\nLimitations:');
      for (const limitation of result.limitations) {
        console.log(`  - ${limitation}`);
      }
    }
    if (result.errors.length > 0) {
      console.log('\nErrors:');
      for (const error of result.errors) {
        console.log(`  - ${error}`);
      }
    }
  }

  printAutoApplySummary(result: AutoApplySummaryView): void {
    console.log('\nAUTO-APPLY SUMMARY\n');
    console.log(`Requested jobsnum:        ${String(result.jobsNum).padStart(8)}`);
    console.log(`Target (vs credits):      ${String(result.target).padStart(8)}`);
    console.log(`Submitted:                ${String(result.submitted).padStart(8)}`);
    console.log(`Skipped:                  ${String(result.skipped).padStart(8)}`);
    console.log(`Failed:                   ${String(result.failed).padStart(8)}`);
    console.log(`Attempted:                ${String(result.attempted).padStart(8)}`);
    console.log(`Credits at start:         ${String(result.creditsAvailableAtStart).padStart(8)}`);
    console.log(`Credits remaining (est.): ${String(result.creditsRemainingEstimate).padStart(8)}`);
    console.log(`\nStopped: ${result.stoppedReason}`);
    if (result.limitations.length > 0) {
      console.log('\nLimitations:');
      for (const limitation of result.limitations) {
        console.log(`  - ${limitation}`);
      }
    }
  }

  printStats(
    jobs: Job[],
    options: { scope: 'today' | 'all'; day?: string }
  ): void {
    const stats = computeJobStats(jobs);

    if (options.scope === 'today') {
      console.log(`Stats for ${options.day ?? 'today'}`);
    } else {
      console.log('Stats (all days)');
    }

    console.log(`Total jobs: ${stats.total}`);
    console.log(`With application URL: ${stats.withApplicationUrl}`);
    console.log(`Without application URL: ${stats.withoutApplicationUrl}`);
    console.log('By status:');
    for (const [status, count] of Object.entries(stats.byStatus)) {
      console.log(`  ${status}: ${count}`);
    }

    if (options.scope === 'all') {
      const groups = groupJobsByDay(jobs);
      console.log('By day:');
      if (groups.length === 0) {
        console.log('  (none)');
        return;
      }
      for (const group of groups) {
        const dayStats = computeJobStats(group.jobs);
        console.log(`  ${group.date} (${dayStats.total})`);
        for (const [status, count] of Object.entries(dayStats.byStatus)) {
          console.log(`    ${status}: ${count}`);
        }
      }
    }
  }
}
