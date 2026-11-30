#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { JobStatus } from './domain/enums/JobStatus.js';
import { exitCodeForStoppedReason } from './domain/types/AutoApplyResult.js';
import { createApp } from './composition-root.js';
import { logger } from './infrastructure/logging/logger.js';
import { JobResultsPresenter } from './presentation/cli/JobResultsPresenter.js';
import { parseArgs, printHelp } from './presentation/cli/parseArgs.js';
import { printClientMetadataDocument } from './presentation/cli/printClientMetadata.js';
import { exportJobsToDocs } from './presentation/cli/exportJobs.js';
import {
  dayKey,
  filterJobsForLocalDay,
} from './presentation/cli/groupJobsByDay.js';
import {
  exportDiscoverCompanyList,
  formatMdY,
  printDiscoverStats,
} from './presentation/cli/discoverCompanyList.js';
import { mergeDiscoverCriteria } from './presentation/cli/mergeDiscoverCriteria.js';

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  if (args.help || args.command === 'help') {
    printHelp();
    return;
  }

  if (args.command === 'auth:metadata') {
    const urlFlagIndex = process.argv.indexOf('--url');
    const metadataUrl =
      urlFlagIndex >= 0 ? process.argv[urlFlagIndex + 1] : process.env.OAUTH_CLIENT_METADATA_URL;
    if (!metadataUrl) {
      console.error(
        'Usage: npm run auth:metadata -- --url https://your.domain/oauth-client-metadata.json'
      );
      process.exitCode = 1;
      return;
    }
    printClientMetadataDocument(metadataUrl);
    return;
  }

  const envOverrides: Record<string, string | undefined> = {};
  if (args.noThrottle) {
    envOverrides.MCP_MIN_DELAY_MS = '0';
    envOverrides.MCP_MAX_DELAY_MS = '0';
  }

  const app = createApp(envOverrides);
  const presenter = new JobResultsPresenter();

  const ac = new AbortController();
  const onSigInt = () => {
    console.log('\nCancellation requested…');
    ac.abort();
  };
  process.on('SIGINT', onSigInt);

  try {
    switch (args.command) {
      case 'auth:logout': {
        await app.authProvider.invalidateCredentials('all');
        console.log('Cleared JobScout Simplify OAuth credentials from Keychain.');
        break;
      }

      case 'auth:simplify': {
        console.log('Starting Simplify MCP authentication…');
        if (!app.env.OAUTH_CLIENT_METADATA_URL && !app.env.OAUTH_CLIENT_ID) {
          console.error(
            'Missing OAUTH_CLIENT_METADATA_URL in .env. Run npm run auth:metadata first.'
          );
          process.exitCode = 1;
          break;
        }
        if (args.force) {
          await app.authProvider.invalidateCredentials('all');
          console.log('Cleared existing credentials (--force).');
        }
        console.log(`Using client metadata: ${app.env.OAUTH_CLIENT_METADATA_URL ?? app.env.OAUTH_CLIENT_ID}`);
        await app.mcpClient.connect();
        const tokens = await app.authProvider.tokens();
        const grantedScope = tokens?.scope ?? '(unknown)';
        console.log('Simplify MCP authentication successful. Credentials stored in macOS Keychain.');
        console.log(`Granted scope: ${grantedScope}`);
        if (!String(grantedScope).split(/\s+/).includes('mcp:write')) {
          console.error(
            '\nERROR: Token is missing mcp:write. Autopilot apply will fail with insufficient_scope.'
          );
          console.error(
            'Run: npm run auth:simplify -- --force\nThen approve write/Apply (not read-only) in the Simplify consent UI.'
          );
          process.exitCode = 1;
        }
        await app.mcpClient.disconnect();
        break;
      }

      case 'mcp:tools': {
        await app.mcpClient.connect();
        const tools = await app.mcpClient.listTools();
        app.toolRegistry.resolve(tools);
        console.log(`Found ${tools.length} tools:\n`);
        for (const tool of tools) {
          console.log(`- ${tool.name}`);
          if (tool.description) console.log(`  ${tool.description}`);
          if (tool.inputSchema) {
            console.log(`  inputSchema: ${JSON.stringify(tool.inputSchema)}`);
          }
          if (tool.outputSchema) {
            console.log(`  outputSchema: ${JSON.stringify(tool.outputSchema)}`);
          }
          console.log('');
        }
        console.log('Resolved discovery operations:');
        console.log(JSON.stringify(app.toolRegistry.listResolved(), null, 2));
        console.log('Resolved auto-apply operations:');
        console.log(JSON.stringify(app.toolRegistry.listAutoApplyResolved(), null, 2));

        mkdirSync('docs', { recursive: true });
        writeFileSync(
          'docs/simplify-mcp-capabilities.live.json',
          JSON.stringify(
            {
              fetchedAt: new Date().toISOString(),
              tools,
              operations: app.toolRegistry.listResolved(),
              autoApplyOperations: app.toolRegistry.listAutoApplyResolved(),
            },
            null,
            2
          )
        );
        console.log('\nWrote docs/simplify-mcp-capabilities.live.json');
        await app.mcpClient.disconnect();
        break;
      }

      case 'discover': {
        const criteria = mergeDiscoverCriteria(app.criteria, args);
        presenter.printDiscoveryHeader(
          criteria,
          app.discoveryAdapters.length,
          app.discoveryAdapters.map((adapter) => adapter.source)
        );

        let index = 0;
        const result = await app.discoverJobs.execute({
          criteria,
          persist: args.persist,
          signal: ac.signal,
          adapterConcurrency: app.env.DISCOVERY_ADAPTER_CONCURRENCY,
          ...(args.source !== undefined ? { source: args.source } : {}),
          onJob: (job) => {
            index += 1;
            presenter.printJob(job, index);
          },
        });
        presenter.printSummary(result);
        if (result.runStatus === 'FAILED') process.exitCode = 1;
        break;
      }

      case 'discover:agent': {
        if (!app.discoverJobsWithAgent) {
          console.error(
            'Agent discovery requires OPENAI_API_KEY in the environment.'
          );
          process.exitCode = 1;
          break;
        }
        const criteria = mergeDiscoverCriteria(app.criteria, args);
        const target =
          args.target !== undefined && Number.isFinite(args.target) && args.target > 0
            ? Math.floor(args.target)
            : undefined;
        console.log('Agentic job discovery');
        console.log(
          `dryRun=${args.dryRun} target=${target ?? '(config default)'} adapters=${app.discoveryAdapters.length}`
        );
        const result = await app.discoverJobsWithAgent.execute({
          criteria,
          careerProfile: app.careerProfile,
          dryRun: args.dryRun,
          signal: ac.signal,
          hasAdapters: app.discoveryAdapters.length > 0,
          ...(args.prompt ? { objective: args.prompt } : {}),
          config: {
            ...(target !== undefined ? { targetNewActionableJobs: target } : {}),
            ...(args.maxMinutes !== undefined && Number.isFinite(args.maxMinutes)
              ? { maxDurationMs: Math.floor(args.maxMinutes) * 60_000 }
              : {}),
            ...(args.maxCostUsd !== undefined && Number.isFinite(args.maxCostUsd)
              ? { maxEstimatedCostUsd: args.maxCostUsd }
              : {}),
          },
          onLog: (line) => console.log(line),
        });
        console.log('\n--- Agent summary ---');
        console.log(`stopReason: ${result.stopReason}`);
        console.log(`steps: ${result.steps}`);
        console.log(`elapsedMs: ${result.elapsedMs}`);
        console.log(`webCoverageIncomplete: ${result.webCoverageIncomplete}`);
        console.log(JSON.stringify(result.counters, null, 2));
        if (
          result.stopReason === 'FAILED' ||
          result.stopReason === 'PARTIAL_FAILURE'
        ) {
          process.exitCode = 1;
        }
        break;
      }

      case 'discover:stats': {
        const all = await app.repository.listAll();
        printDiscoverStats(all, 'today');
        break;
      }

      case 'discover:stats-all': {
        const all = await app.repository.listAll();
        printDiscoverStats(all, 'all');
        break;
      }

      case 'discover:export': {
        const all = await app.repository.listAll();
        const today = filterJobsForLocalDay(all);
        const filePath = exportDiscoverCompanyList(all, { scope: 'today' });
        console.log(
          `Exported ${today.filter((j) => j.applicationUrl).length} job(s) for ${dayKey(new Date())} to ${filePath}`
        );
        break;
      }

      case 'discover:export-unsubmitted': {
        const all = await app.repository.listAll();
        const today = filterJobsForLocalDay(all);
        const filePath = exportDiscoverCompanyList(all, {
          scope: 'today',
          excludeStatuses: [JobStatus.SUBMITTED],
          filenamePrefix: 'discover-unsubmitted',
          headerLabel: `${formatMdY(new Date())} (not SUBMITTED)`,
        });
        const count = today.filter(
          (j) => j.applicationUrl && j.status !== JobStatus.SUBMITTED
        ).length;
        console.log(
          `Exported ${count} unsubmitted job(s) for ${dayKey(new Date())} to ${filePath}`
        );
        break;
      }

      case 'discover:export-all': {
        const all = await app.repository.listAll();
        const filePath = exportDiscoverCompanyList(all, { scope: 'all' });
        console.log(
          `Exported ${all.filter((j) => j.applicationUrl).length} job(s) (all days) to ${filePath}`
        );
        break;
      }

      case 'jobs:auto-apply': {
        const jobsNum =
          args.jobsNum !== undefined && Number.isFinite(args.jobsNum) && args.jobsNum > 0
            ? Math.floor(args.jobsNum)
            : 30;

        console.log(`Simplify Autopilot auto-apply (target submissions: ${jobsNum})\n`);
        await app.mcpClient.connect();

        let index = 0;
        const result = await app.autoApplySimplifyJobs.execute({
          jobsNum,
          criteria: app.criteria,
          mcpMinDelayMs: app.criteria.mcpMinDelayMs ?? 2_000,
          mcpMaxDelayMs: app.criteria.mcpMaxDelayMs ?? 5_000,
          runTimeoutMs: app.env.AUTO_APPLY_RUN_TIMEOUT_MS,
          maxMatchPages: app.env.AUTO_APPLY_MAX_MATCH_PAGES,
          maxSearchPages: app.env.AUTO_APPLY_MAX_SEARCH_PAGES,
          maxConsecutiveSkips: app.env.AUTO_APPLY_MAX_CONSECUTIVE_SKIPS,
          ...(app.env.AUTO_APPLY_MAX_ATTEMPTS !== undefined
            ? { maxAttempts: app.env.AUTO_APPLY_MAX_ATTEMPTS }
            : {}),
          signal: ac.signal,
          onEvent: (event) => {
            index += 1;
            if (event.type === 'submit') {
              console.log(
                `#${index} SUBMITTED ${event.candidate.title} @ ${event.candidate.company} [${event.status}]`
              );
              if (event.applicationUrl) {
                console.log(`    autopilot: ${event.applicationUrl}`);
              }
            } else if (event.type === 'skip') {
              console.log(
                `#${index} SKIP ${event.candidate.title} @ ${event.candidate.company} (${event.reason})`
              );
            } else {
              console.log(
                `#${index} FAIL ${event.candidate.title} @ ${event.candidate.company} (${event.reason})`
              );
            }
          },
        });

        presenter.printAutoApplySummary(result);
        process.exitCode = exitCodeForStoppedReason(result.stoppedReason);
        await app.mcpClient.disconnect();
        break;
      }

      case 'jobs:import-urls': {
        if (!args.file) {
          console.error('Usage: npm run jobs:import-urls -- --file path/to/urls.json');
          process.exitCode = 2;
          break;
        }
        try {
          const result = await app.importJobsFromUrlFile.execute({ filePath: args.file });
          console.log('\nURL IMPORT SUMMARY\n');
          console.log(`Read:          ${String(result.read).padStart(8)}`);
          console.log(`Invalid:       ${String(result.invalid).padStart(8)}`);
          console.log(`Unique:        ${String(result.unique).padStart(8)}`);
          console.log(`Inserted:      ${String(result.inserted).padStart(8)}`);
          console.log(`Rediscovered:  ${String(result.rediscovered).padStart(8)}`);
        } catch (error) {
          console.error(error instanceof Error ? error.message : String(error));
          process.exitCode = 2;
        }
        break;
      }

      case 'jobs:list': {
        const status = args.status as JobStatus | undefined;
        const jobs = status
          ? await app.repository.findByStatus(status)
          : await app.repository.listAll();
        presenter.printJobsTable(jobs);
        break;
      }

      case 'jobs:stats': {
        const all = await app.repository.listAll();
        const today = filterJobsForLocalDay(all);
        presenter.printStats(today, { scope: 'today', day: dayKey(new Date()) });
        break;
      }

      case 'jobs:stats-all': {
        const all = await app.repository.listAll();
        presenter.printStats(all, { scope: 'all' });
        break;
      }

      case 'jobs:export': {
        const status = args.status as JobStatus | undefined;
        const loaded = status
          ? await app.repository.findByStatus(status)
          : await app.repository.listAll();
        const today = filterJobsForLocalDay(loaded);
        const day = dayKey(new Date());
        const filePath = exportJobsToDocs(today, {
          scope: 'today',
          ...(status !== undefined ? { status } : {}),
        });
        console.log(`Exported ${today.length} job(s) for ${day} to ${filePath}`);
        break;
      }

      case 'jobs:export-all': {
        const status = args.status as JobStatus | undefined;
        const jobs = status
          ? await app.repository.findByStatus(status)
          : await app.repository.listAll();
        const filePath = exportJobsToDocs(jobs, {
          scope: 'all',
          ...(status !== undefined ? { status } : {}),
        });
        console.log(`Exported ${jobs.length} job(s) (all days) to ${filePath}`);
        break;
      }

      default:
        console.error(`Unknown command: ${args.command}`);
        printHelp();
        process.exitCode = 1;
    }
  } catch (error) {
    logger.error({ err: error }, 'Command failed');
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  } finally {
    process.off('SIGINT', onSigInt);
    await app.mcpClient.disconnect().catch(() => undefined);
  }
}

void main();
