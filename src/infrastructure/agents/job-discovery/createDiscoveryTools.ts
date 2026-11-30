/**
 * Builds the ToolLoopAgent tool set for one discovery run.
 *
 * Tool groups:
 * - Search:   searchWeb, listDiscoverySources, searchDiscoverySource
 * - Inspect:  inspectJobPage, checkJobExists
 * - Fit:      evaluateJobFit (structured JSON vs career + scoring config)
 * - Persist:  registerDiscoveredJobs (fit → PENDING / NEEDS_REVIEW / SKIPPED)
 * - Control:  getDiscoveryProgress, finishDiscovery
 *
 * Every mutating tool updates DiscoveryRunContext (evidence, fits, counters, logs).
 * Budgets are reserved before network / LLM work; dry-run skips DB writes.
 */
import { randomUUID } from 'node:crypto';
import { tool } from 'ai';
import { z } from 'zod';
import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { IJobFitEvaluator } from '../../../application/ports/IJobFitEvaluator.js';
import type { IJobRepository } from '../../../application/ports/IJobRepository.js';
import type { IWebSearchProvider } from '../../../application/ports/IWebSearchProvider.js';
import type { DiscoveryRunContext } from '../../../application/services/DiscoveryRunContext.js';
import {
  JobFilteringService,
  titleMatchesKeywords,
} from '../../../application/services/JobFilteringService.js';
import { JobStatus } from '../../../domain/enums/JobStatus.js';
import type { JobSearchCriteria } from '../../../domain/types/JobSearchCriteria.js';
import type { FitDecision } from '../../../application/ports/IJobFitEvaluator.js';
import type { PublicJobPageReader } from '../../web/PublicJobPageReader.js';
import { mapAgentCandidate } from './AgentDiscoveredJobMapper.js';

/** Map structured fit decision → persisted JobStatus. */
function fitToStatus(decision: FitDecision): JobStatus {
  if (decision === 'STRONG' || decision === 'GOOD') return JobStatus.PENDING;
  if (decision === 'WEAK') return JobStatus.NEEDS_REVIEW;
  return JobStatus.SKIPPED;
}

export interface DiscoveryToolsDeps {
  ctx: DiscoveryRunContext;
  webSearch: IWebSearchProvider;
  pageReader: PublicJobPageReader;
  fitEvaluator: IJobFitEvaluator;
  adapters: IJobDiscoveryAdapter[];
  repository: IJobRepository;
  criteria: JobSearchCriteria;
  filtering: JobFilteringService;
}

export function createDiscoveryTools(deps: DiscoveryToolsDeps) {
  const {
    ctx,
    webSearch,
    pageReader,
    fitEvaluator,
    adapters,
    repository,
    criteria,
    filtering,
  } = deps;

  return {
    // --- Search ---
    searchWeb: tool({
      description:
        'Live web search for job postings via OpenAI hosted web_search. Returns evidence-backed URL candidates.',
      inputSchema: z.object({
        query: z.string().min(3),
        allowedDomains: z.array(z.string()).optional(),
        freshnessPreferenceDays: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(20).default(8),
      }),
      execute: async (input) => {
        if (!ctx.reserveWebSearch()) {
          ctx.appendLog(
            `searchWeb "${input.query}" → WEB_SEARCH_BUDGET_EXHAUSTED`
          );
          return { error: 'WEB_SEARCH_BUDGET_EXHAUSTED' };
        }
        try {
          const result = await webSearch.search(
            {
              query: input.query,
              allowedDomains: input.allowedDomains,
              freshnessPreferenceDays: input.freshnessPreferenceDays,
              limit: input.limit,
            },
            ctx.signal
          );
          ctx.addTokenUsage(
            result.usage?.inputTokens,
            result.usage?.outputTokens
          );
          for (const c of result.candidates) {
            ctx.putEvidence({
              evidenceRef: c.evidenceRef,
              type: 'web_search',
              url: c.url,
              retrievedAt: new Date().toISOString(),
              verification: 'SEARCH_CANDIDATE',
              title: c.title,
              summary: c.summary,
            });
          }
          const preview = result.candidates
            .slice(0, 5)
            .map((c) => c.title ?? c.url)
            .join('; ');
          ctx.appendLog(
            `searchWeb "${input.query}" → ${result.candidates.length} candidates` +
              (preview ? `: ${preview}` : '')
          );
          if (result.candidates.length === 0) ctx.markUnproductive();
          return {
            candidates: result.candidates,
            limitations: result.limitations,
            searchExecuted: result.searchExecuted,
          };
        } catch (error) {
          ctx.appendLog(
            `searchWeb failed: ${error instanceof Error ? error.message : String(error)}`
          );
          return {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }),

    // --- Inspect ---
    inspectJobPage: tool({
      description:
        'Fetch and verify a public job page. Stores description text for evaluateJobFit.',
      inputSchema: z.object({
        evidenceRef: z.string().optional(),
        url: z.string().url().optional(),
      }),
      execute: async (input) => {
        if (!ctx.reservePageInspection()) {
          ctx.appendLog('inspectJobPage → PAGE_INSPECTION_BUDGET_EXHAUSTED');
          return { error: 'PAGE_INSPECTION_BUDGET_EXHAUSTED' };
        }
        const existing = input.evidenceRef
          ? ctx.getEvidence(input.evidenceRef)
          : undefined;
        const url = input.url ?? existing?.url;
        if (!url) {
          ctx.appendLog('inspectJobPage → MISSING_URL');
          return { error: 'MISSING_URL' };
        }

        try {
          const page = await pageReader.read(url, ctx.signal);
          const evidenceRef = existing?.evidenceRef ?? `page:${randomUUID()}`;
          ctx.putEvidence({
            evidenceRef,
            type: 'page_inspect',
            url: page.finalUrl,
            retrievedAt: new Date().toISOString(),
            verification: page.status,
            title: page.title,
            company: page.company,
            location: page.location,
            description: page.description,
            applicationUrl: page.applicationUrl,
            sourceUrl: page.finalUrl,
            postedAt: page.postedAt,
          });
          ctx.appendLog(
            `inspectJobPage ${page.status} ${page.title ?? page.finalUrl}` +
              (page.company ? ` @ ${page.company}` : '')
          );
          return {
            evidenceRef,
            ...page,
          };
        } catch (error) {
          ctx.appendLog(
            `inspectJobPage failed: ${error instanceof Error ? error.message : String(error)}`
          );
          return {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }),

    // --- Search (adapters / boards) ---
    listDiscoverySources: tool({
      description:
        'List registered discovery adapters and basic capabilities (no credentials).',
      inputSchema: z.object({}),
      execute: async () => {
        const sources = adapters.map((a) => ({
          sourceId: a.source,
          usable: true,
          notes: 'Supports JobSearchCriteria via discover()',
        }));
        ctx.appendLog(`listDiscoverySources → ${sources.length} sources`);
        return { sources };
      },
    }),

    searchDiscoverySource: tool({
      description:
        'Run an existing registered discovery adapter and store candidate evidence refs.',
      inputSchema: z.object({
        sourceId: z.string(),
        limit: z.number().int().min(1).max(50).default(15),
      }),
      execute: async (input) => {
        if (!ctx.reserveSourceCall()) {
          ctx.appendLog(
            `searchDiscoverySource ${input.sourceId} → SOURCE_CALL_BUDGET_EXHAUSTED`
          );
          return { error: 'SOURCE_CALL_BUDGET_EXHAUSTED' };
        }
        const adapter = adapters.find(
          (a) => a.source.toUpperCase() === input.sourceId.toUpperCase()
        );
        if (!adapter) {
          ctx.appendLog(
            `searchDiscoverySource → UNKNOWN_SOURCE:${input.sourceId}`
          );
          return { error: `UNKNOWN_SOURCE:${input.sourceId}` };
        }

        const candidates: Array<{
          evidenceRef: string;
          title: string;
          company: string;
        }> = [];
        let retrieved = 0;
        try {
          for await (const job of adapter.discover(criteria, ctx.signal)) {
            if (ctx.signal.aborted || ctx.targetReached()) break;
            retrieved += 1;
            const evidenceRef = `adapter:${adapter.source}:${randomUUID()}`;
            ctx.putEvidence({
              evidenceRef,
              type: 'adapter',
              url: job.applicationUrl ?? job.sourceUrl ?? `adapter://${adapter.source}`,
              retrievedAt: new Date().toISOString(),
              verification: 'VERIFIED',
              title: job.title,
              company: job.company,
              location: job.location,
              workplaceType: job.workplaceType,
              applicationUrl: job.applicationUrl,
              sourceUrl: job.sourceUrl,
              externalId: job.externalId,
              sponsorshipStatus: job.sponsorshipStatus,
              employmentType: job.employmentType,
              postedAt: job.postedAt?.toISOString(),
              sourceId: adapter.source,
              description: `${job.title} at ${job.company}. Location: ${job.location ?? 'unknown'}. Workplace: ${job.workplaceType ?? 'unknown'}.`,
            });
            candidates.push({
              evidenceRef,
              title: job.title,
              company: job.company,
            });
            if (candidates.length >= input.limit) break;
          }
        } catch (error) {
          ctx.appendLog(
            `searchDiscoverySource ${adapter.source} error: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
          return {
            error: error instanceof Error ? error.message : String(error),
            retrieved,
            candidates,
          };
        }

        const preview = candidates
          .slice(0, 5)
          .map((c) => `${c.title} @ ${c.company}`)
          .join('; ');
        ctx.appendLog(
          `searchDiscoverySource ${adapter.source} → ${candidates.length}/${retrieved}` +
            (preview ? `: ${preview}` : '') +
            (candidates.length === 0
              ? ' (empty — check COMPANY_BOARDS_PATH / active boards for this ATS)'
              : '')
        );
        if (candidates.length === 0) ctx.markUnproductive();
        return { sourceId: adapter.source, retrieved, candidates };
      },
    }),

    checkJobExists: tool({
      description:
        'Check whether a candidate already exists in the local job database by application URL.',
      inputSchema: z.object({
        evidenceRef: z.string().optional(),
        applicationUrl: z.string().url().optional(),
      }),
      execute: async (input) => {
        const evidence = input.evidenceRef
          ? ctx.getEvidence(input.evidenceRef)
          : undefined;
        const url = input.applicationUrl ?? evidence?.applicationUrl ?? evidence?.url;
        if (!url) {
          ctx.appendLog('checkJobExists → MISSING_URL');
          return { error: 'MISSING_URL' };
        }
        const existing = await repository.findByApplicationUrl(url);
        ctx.appendLog(
          `checkJobExists ${url} → exists=${Boolean(existing)}` +
            (existing?.status ? ` status=${existing.status}` : '')
        );
        return {
          exists: Boolean(existing),
          status: existing?.status,
          id: existing?.id,
        };
      },
    }),

    // --- Fit ---
    evaluateJobFit: tool({
      description:
        'Structured JSON fit evaluation against the career profile and scoring config. Pass retrieved job description fields.',
      inputSchema: z.object({
        jobs: z
          .array(
            z.object({
              evidenceRef: z.string(),
              title: z.string().optional(),
              company: z.string().optional(),
              location: z.string().optional(),
              workplaceType: z.string().optional(),
              description: z.string().optional(),
              applicationUrl: z.string().optional(),
              sourceUrl: z.string().optional(),
              sponsorshipStatus: z
                .enum(['SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN'])
                .optional(),
              employmentType: z.string().optional(),
            })
          )
          .min(1)
          .max(10),
      }),
      execute: async (input) => {
        if (!ctx.reserveFitEvaluation(input.jobs.length)) {
          ctx.appendLog('evaluateJobFit → FIT_EVAL_BUDGET_EXHAUSTED');
          return { error: 'FIT_EVAL_BUDGET_EXHAUSTED' };
        }

        const payloads = input.jobs.map((job) => {
          const evidence = ctx.getEvidence(job.evidenceRef);
          return {
            evidenceRef: job.evidenceRef,
            title: job.title ?? evidence?.title ?? 'Unknown title',
            company: job.company ?? evidence?.company ?? 'Unknown company',
            location: job.location ?? evidence?.location,
            workplaceType: job.workplaceType ?? evidence?.workplaceType,
            description:
              job.description ??
              evidence?.description ??
              evidence?.summary ??
              '',
            applicationUrl: job.applicationUrl ?? evidence?.applicationUrl,
            sourceUrl: job.sourceUrl ?? evidence?.sourceUrl ?? evidence?.url,
            sponsorshipStatus:
              job.sponsorshipStatus ?? evidence?.sponsorshipStatus,
            employmentType: job.employmentType ?? evidence?.employmentType,
          };
        });

        try {
          const results = await fitEvaluator.evaluate(payloads, {
            careerProfile: ctx.careerProfile,
            signal: ctx.signal,
          });
          for (const result of results) {
            ctx.putFit(result);
            // Enrich evidence sponsorship from fit when known
            const evidence = ctx.getEvidence(result.evidenceRef);
            if (evidence && result.sponsorshipSignal !== 'UNKNOWN') {
              ctx.putEvidence({
                ...evidence,
                sponsorshipStatus: result.sponsorshipSignal,
              });
            }
          }
          const byRef = new Map(payloads.map((p) => [p.evidenceRef, p]));
          const resultsWithTitleMatch = results.map((r) => {
            const job = byRef.get(r.evidenceRef);
            const titleMatch = titleMatchesKeywords(
              job?.title ?? '',
              criteria.keywords
            );
            return { ...r, titleMatch };
          });
          ctx.appendLog(
            `evaluateJobFit → ${resultsWithTitleMatch
              .map((r) => {
                const job = byRef.get(r.evidenceRef);
                const label = job
                  ? `${job.title} @ ${job.company}`
                  : r.evidenceRef;
                const sponsorshipNote =
                  r.decision === 'NO_FIT' &&
                  r.score >= 60 &&
                  (r.sponsorshipSignal === 'NOT_SUPPORTED' ||
                    r.mismatches.includes('explicit_no_sponsorship'))
                    ? ' [forced NO_FIT: explicit_no_sponsorship]'
                    : '';
                const titleNote = r.titleMatch ? '' : ' [titleMatch=false]';
                return `${label}: ${r.decision}(${r.score})${sponsorshipNote}${titleNote}`;
              })
              .join('; ')}`
          );
          return { results: resultsWithTitleMatch };
        } catch (error) {
          ctx.appendLog(
            `evaluateJobFit failed: ${error instanceof Error ? error.message : String(error)}`
          );
          return {
            error: error instanceof Error ? error.message : String(error),
          };
        }
      },
    }),

    // --- Persist ---
    registerDiscoveredJobs: tool({
      description:
        'Validate evidence + prior fit results, apply filters, and persist jobs with PENDING / NEEDS_REVIEW / SKIPPED.',
      inputSchema: z.object({
        jobs: z
          .array(
            z.object({
              evidenceRefs: z.array(z.string()).min(1),
              title: z.string().optional(),
              company: z.string().optional(),
              location: z.string().optional(),
              workplaceType: z.string().optional(),
              sourceUrl: z.string().optional(),
              applicationUrl: z.string().optional(),
              externalId: z.string().optional(),
              postedAt: z.string().optional(),
              employmentType: z.string().optional(),
              sponsorshipStatus: z
                .enum(['SUPPORTED', 'NOT_SUPPORTED', 'UNKNOWN'])
                .optional(),
            })
          )
          .min(1)
          .max(10),
      }),
      execute: async (input) => {
        if (input.jobs.length > ctx.config.maxRegistrationBatchSize) {
          ctx.appendLog(
            `registerDiscoveredJobs → BATCH_TOO_LARGE (${input.jobs.length})`
          );
          return { error: 'BATCH_TOO_LARGE' };
        }

        const outcomes: Array<Record<string, unknown>> = [];

        for (const candidate of input.jobs) {
          if (ctx.signal.aborted) {
            outcomes.push({ outcome: 'CANCELLED' });
            break;
          }

          const evidenceList = candidate.evidenceRefs
            .map((ref) => ctx.getEvidence(ref))
            .filter((e): e is NonNullable<typeof e> => Boolean(e));

          if (evidenceList.length !== candidate.evidenceRefs.length) {
            outcomes.push({
              outcome: 'INVALID_EVIDENCE',
              evidenceRefs: candidate.evidenceRefs,
            });
            ctx.counters.rejected += 1;
            continue;
          }

          const primaryRef = candidate.evidenceRefs[0]!;
          let fit = ctx.getFit(primaryRef);
          if (!fit) {
            // Auto-evaluate once if missing
            if (!ctx.reserveFitEvaluation(1)) {
              outcomes.push({
                outcome: 'FIT_REQUIRED',
                evidenceRef: primaryRef,
              });
              continue;
            }
            const primary = evidenceList[0]!;
            const evaluated = await fitEvaluator.evaluate(
              [
                {
                  evidenceRef: primaryRef,
                  title: candidate.title ?? primary.title ?? 'Unknown',
                  company: candidate.company ?? primary.company ?? 'Unknown',
                  location: candidate.location ?? primary.location,
                  workplaceType:
                    candidate.workplaceType ?? primary.workplaceType,
                  description: primary.description ?? primary.summary ?? '',
                  applicationUrl:
                    candidate.applicationUrl ?? primary.applicationUrl,
                  sourceUrl: candidate.sourceUrl ?? primary.sourceUrl ?? primary.url,
                  sponsorshipStatus:
                    candidate.sponsorshipStatus ?? primary.sponsorshipStatus,
                  employmentType:
                    candidate.employmentType ?? primary.employmentType,
                },
              ],
              { careerProfile: ctx.careerProfile, signal: ctx.signal }
            );
            fit = evaluated[0];
            if (fit) ctx.putFit(fit);
          }

          if (!fit) {
            outcomes.push({ outcome: 'FIT_FAILED', evidenceRef: primaryRef });
            continue;
          }

          const mapped = mapAgentCandidate(candidate, evidenceList);
          if ('error' in mapped) {
            outcomes.push({ outcome: mapped.error, evidenceRef: primaryRef });
            ctx.counters.rejected += 1;
            ctx.appendLog(
              `reject ${candidate.title ?? primaryRef}: ${mapped.error}`
            );
            continue;
          }

          // Explicit no sponsorship → SKIPPED
          if (
            mapped.sponsorshipStatus === 'NOT_SUPPORTED' ||
            fit.sponsorshipSignal === 'NOT_SUPPORTED'
          ) {
            if (fit.decision !== 'NO_FIT' || fit.score >= 60) {
              ctx.appendLog(
                `sponsorship force-skip ${mapped.title} @ ${mapped.company} ` +
                  `(was ${fit.decision} ${fit.score})`
              );
            }
            mapped.sponsorshipStatus = 'NOT_SUPPORTED';
            fit = { ...fit, decision: 'NO_FIT', sponsorshipSignal: 'NOT_SUPPORTED' };
          }

          let preferredStatus = fitToStatus(fit.decision);

          // Hard location/workplace filters still apply for PENDING path
          const filter = filtering.evaluate(mapped, criteria);
          if (
            filter.decision === 'REJECT' &&
            filter.reason !== 'explicit_no_sponsorship'
          ) {
            // STRONG/GOOD + title-only miss → keep as NEEDS_REVIEW instead of drop
            if (
              preferredStatus === JobStatus.PENDING &&
              filter.reason === 'title_not_relevant'
            ) {
              preferredStatus = JobStatus.NEEDS_REVIEW;
              ctx.appendLog(
                `title gate → NEEDS_REVIEW ${mapped.title} @ ${mapped.company} ` +
                  `(fit ${fit.decision} ${fit.score})`
              );
            } else if (preferredStatus === JobStatus.PENDING) {
              // Keep SKIPPED/REVIEW from fit for no-fit; for hard rejects skip insert
              outcomes.push({
                outcome: 'REJECTED',
                reason: filter.reason,
                evidenceRef: primaryRef,
              });
              ctx.counters.rejected += 1;
              ctx.appendLog(
                `reject ${mapped.title} @ ${mapped.company}: ${filter.reason} ` +
                  `(fit ${fit.decision} ${fit.score})`
              );
              continue;
            }
          }

          if (filter.decision === 'REJECT' && filter.reason === 'explicit_no_sponsorship') {
            // Persist as SKIPPED
            fit = { ...fit, decision: 'NO_FIT' };
            preferredStatus = JobStatus.SKIPPED;
          }

          const status = preferredStatus;

          if (ctx.dryRun) {
            if (status === JobStatus.PENDING) ctx.counters.wouldInsert += 1;
            else if (status === JobStatus.NEEDS_REVIEW) {
              ctx.counters.wouldReview += 1;
            } else ctx.counters.wouldSkip += 1;
            outcomes.push({
              outcome:
                status === JobStatus.PENDING
                  ? 'WOULD_INSERT'
                  : status === JobStatus.NEEDS_REVIEW
                    ? 'WOULD_REVIEW'
                    : 'WOULD_SKIP',
              fit: fit.decision,
              score: fit.score,
              title: mapped.title,
              company: mapped.company,
            });
            ctx.appendLog(
              `dry-run ${status} ${mapped.title} @ ${mapped.company} (${fit.decision})`
            );
            continue;
          }

          try {
            const { job, inserted } = await repository.upsertDiscoveredJob(
              mapped,
              { preferredStatus: status }
            );
            if (!inserted) {
              ctx.counters.duplicates += 1;
              outcomes.push({
                outcome: 'DUPLICATE',
                id: job.id,
                status: job.status,
                title: job.title,
              });
              ctx.appendLog(`duplicate ${job.title} @ ${job.company}`);
              continue;
            }

            if (status === JobStatus.PENDING) ctx.counters.pendingInserted += 1;
            else if (status === JobStatus.NEEDS_REVIEW) {
              ctx.counters.needsReview += 1;
            } else ctx.counters.skipped += 1;

            outcomes.push({
              outcome: 'INSERTED',
              id: job.id,
              status,
              fit: fit.decision,
              score: fit.score,
              title: job.title,
              company: job.company,
              applicationUrl: job.applicationUrl,
            });
            ctx.appendLog(
              `+ [${status}] ${job.title} @ ${job.company} (${fit.decision} ${fit.score})`
            );
          } catch (error) {
            outcomes.push({
              outcome: 'PERSISTENCE_FAILED',
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }

        const outcomeCounts = new Map<string, number>();
        for (const item of outcomes) {
          const key =
            typeof item.outcome === 'string' ? item.outcome : 'UNKNOWN';
          outcomeCounts.set(key, (outcomeCounts.get(key) ?? 0) + 1);
        }
        const summary =
          [...outcomeCounts.entries()]
            .map(([k, v]) => `${k}=${v}`)
            .join(', ') || 'none';
        ctx.appendLog(
          `registerDiscoveredJobs → ${outcomes.length} outcomes (${summary})`
        );

        return { outcomes, progress: ctx.progressSnapshot() };
      },
    }),

    // --- Control ---
    getDiscoveryProgress: tool({
      description: 'Current counters, budgets remaining, and coverage flags.',
      inputSchema: z.object({}),
      execute: async () => {
        const progress = ctx.progressSnapshot();
        ctx.appendLog(
          `getDiscoveryProgress → pending=${progress.pendingInserted} ` +
            `review=${progress.needsReview} skipped=${progress.skipped} ` +
            `web=${progress.webSearches} source=${progress.sourceCalls} ` +
            `cost~$${progress.estimatedCostUsd} evidence=${progress.evidenceCount}`
        );
        return progress;
      },
    }),

    finishDiscovery: tool({
      description:
        'Request termination of the discovery run. Runtime decides the final stop reason.',
      inputSchema: z.object({
        reason: z.string().min(1),
      }),
      execute: async (input) => {
        ctx.requestFinish(input.reason);
        ctx.appendLog(`finishDiscovery requested: ${input.reason}`);
        return {
          accepted: true,
          reason: input.reason,
          progress: ctx.progressSnapshot(),
        };
      },
    }),
  };
}

export type DiscoveryToolSet = ReturnType<typeof createDiscoveryTools>;
