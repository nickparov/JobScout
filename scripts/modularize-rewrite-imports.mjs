#!/usr/bin/env node
/**
 * Rewrite relative .js imports after modularize-move.mjs.
 * Resolves each import as if the importer were still at its pre-move path,
 * then remaps the target through the move map and emits a new relative path.
 */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const root = process.cwd();

const moves = [
  ['src/domain/entities/Job.ts', 'src/modules/jobs/domain/entities/Job.ts'],
  ['src/domain/enums/JobStatus.ts', 'src/modules/jobs/domain/enums/JobStatus.ts'],
  ['src/domain/enums/JobSource.ts', 'src/modules/jobs/domain/enums/JobSource.ts'],
  ['src/domain/errors/JobNotFoundError.ts', 'src/modules/jobs/domain/errors/JobNotFoundError.ts'],
  ['src/application/ports/IJobRepository.ts', 'src/modules/jobs/application/ports/IJobRepository.ts'],
  ['src/application/use-cases/ListJobs.ts', 'src/modules/jobs/application/use-cases/ListJobs.ts'],
  ['src/application/use-cases/DeleteJob.ts', 'src/modules/jobs/application/use-cases/DeleteJob.ts'],
  ['src/application/use-cases/MarkJobApplied.ts', 'src/modules/jobs/application/use-cases/MarkJobApplied.ts'],
  ['src/application/use-cases/UnmarkJobPending.ts', 'src/modules/jobs/application/use-cases/UnmarkJobPending.ts'],
  ['src/application/use-cases/BatchJobActions.ts', 'src/modules/jobs/application/use-cases/BatchJobActions.ts'],
  ['src/application/use-cases/ImportJobsFromUrlFile.ts', 'src/modules/jobs/application/use-cases/ImportJobsFromUrlFile.ts'],
  ['src/application/util/normalizeImportUrl.ts', 'src/modules/jobs/application/util/normalizeImportUrl.ts'],
  [
    'src/infrastructure/persistence/InMemoryJobRepository.ts',
    'src/modules/jobs/infrastructure/persistence/InMemoryJobRepository.ts',
  ],
  [
    'src/infrastructure/persistence/sequelize/models/JobModel.ts',
    'src/modules/jobs/infrastructure/persistence/JobModel.ts',
  ],
  [
    'src/infrastructure/persistence/sequelize/repositories/SequelizeJobRepository.ts',
    'src/modules/jobs/infrastructure/persistence/SequelizeJobRepository.ts',
  ],
  ['src/presentation/http/jobsRouter.ts', 'src/modules/jobs/presentation/http/jobsRouter.ts'],
  ['src/presentation/http/jobDto.ts', 'src/modules/jobs/presentation/http/jobDto.ts'],
  ['src/presentation/cli/exportJobs.ts', 'src/modules/jobs/presentation/cli/exportJobs.ts'],
  ['src/presentation/cli/groupJobsByDay.ts', 'src/modules/jobs/presentation/cli/groupJobsByDay.ts'],
  ['src/domain/types/JobSearchCriteria.ts', 'src/modules/discovery/domain/types/JobSearchCriteria.ts'],
  ['src/domain/types/LocationScope.ts', 'src/modules/discovery/domain/types/LocationScope.ts'],
  [
    'src/domain/types/DiscoveryLocationMode.ts',
    'src/modules/discovery/domain/types/DiscoveryLocationMode.ts',
  ],
  ['src/domain/types/DiscoveryResult.ts', 'src/modules/discovery/domain/types/DiscoveryResult.ts'],
  ['src/domain/types/CompanyBoard.ts', 'src/modules/discovery/domain/types/CompanyBoard.ts'],
  ['src/domain/enums/DiscoveryErrorCode.ts', 'src/modules/discovery/domain/enums/DiscoveryErrorCode.ts'],
  ['src/domain/errors/DiscoveryError.ts', 'src/modules/discovery/domain/errors/DiscoveryError.ts'],
  [
    'src/application/ports/IJobDiscoveryAdapter.ts',
    'src/modules/discovery/application/ports/IJobDiscoveryAdapter.ts',
  ],
  [
    'src/application/ports/ICompanyBoardRegistry.ts',
    'src/modules/discovery/application/ports/ICompanyBoardRegistry.ts',
  ],
  [
    'src/application/services/JobDiscoveryService.ts',
    'src/modules/discovery/application/services/JobDiscoveryService.ts',
  ],
  [
    'src/application/services/JobFilteringService.ts',
    'src/modules/discovery/application/services/JobFilteringService.ts',
  ],
  [
    'src/application/services/JobDeduplicationService.ts',
    'src/modules/discovery/application/services/JobDeduplicationService.ts',
  ],
  ['src/application/use-cases/DiscoverJobs.ts', 'src/modules/discovery/application/use-cases/DiscoverJobs.ts'],
  ['src/config/jobSearch.config.ts', 'src/modules/discovery/config/jobSearch.config.ts'],
  [
    'src/infrastructure/discovery/CompanyBoardRegistry.ts',
    'src/modules/discovery/infrastructure/CompanyBoardRegistry.ts',
  ],
  [
    'src/infrastructure/discovery/http/discoveryFetch.ts',
    'src/modules/discovery/infrastructure/http/discoveryFetch.ts',
  ],
  [
    'src/infrastructure/discovery/utils/adapterErrors.ts',
    'src/modules/discovery/infrastructure/utils/adapterErrors.ts',
  ],
  [
    'src/infrastructure/discovery/utils/sortJobs.ts',
    'src/modules/discovery/infrastructure/utils/sortJobs.ts',
  ],
  [
    'src/infrastructure/discovery/utils/workplace.ts',
    'src/modules/discovery/infrastructure/utils/workplace.ts',
  ],
  [
    'src/infrastructure/persistence/sequelize/models/DiscoverRunModel.ts',
    'src/modules/discovery/infrastructure/persistence/DiscoverRunModel.ts',
  ],
  [
    'src/infrastructure/runs/DiscoverRunRegistry.ts',
    'src/modules/discovery/infrastructure/runs/DiscoverRunRegistry.ts',
  ],
  ['src/presentation/http/runsRouter.ts', 'src/modules/discovery/presentation/http/runsRouter.ts'],
  [
    'src/presentation/cli/mergeDiscoverCriteria.ts',
    'src/modules/discovery/presentation/cli/mergeDiscoverCriteria.ts',
  ],
  [
    'src/presentation/cli/discoverCompanyList.ts',
    'src/modules/discovery/presentation/cli/discoverCompanyList.ts',
  ],
  [
    'src/presentation/cli/JobResultsPresenter.ts',
    'src/modules/discovery/presentation/cli/JobResultsPresenter.ts',
  ],
  ['src/presentation/cli/parseArgs.ts', 'src/modules/discovery/presentation/cli/parseArgs.ts'],
  [
    'src/application/ports/IExternalSubmissionStatsStore.ts',
    'src/modules/stats/application/ports/IExternalSubmissionStatsStore.ts',
  ],
  [
    'src/application/use-cases/GetSubmittedWeeklyStats.ts',
    'src/modules/stats/application/use-cases/GetSubmittedWeeklyStats.ts',
  ],
  [
    'src/application/use-cases/AddExternalSubmissions.ts',
    'src/modules/stats/application/use-cases/AddExternalSubmissions.ts',
  ],
  ['src/application/services/localDayKey.ts', 'src/modules/stats/application/services/localDayKey.ts'],
  [
    'src/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.ts',
    'src/modules/stats/infrastructure/persistence/InMemoryExternalSubmissionStatsStore.ts',
  ],
  [
    'src/infrastructure/persistence/sequelize/models/ExternalSubmissionDayModel.ts',
    'src/modules/stats/infrastructure/persistence/ExternalSubmissionDayModel.ts',
  ],
  [
    'src/infrastructure/persistence/sequelize/repositories/SequelizeExternalSubmissionStatsStore.ts',
    'src/modules/stats/infrastructure/persistence/SequelizeExternalSubmissionStatsStore.ts',
  ],
  ['src/presentation/http/statsRouter.ts', 'src/modules/stats/presentation/http/statsRouter.ts'],
  ['src/application/ports/ILlmTextGenerator.ts', 'src/modules/ai/application/ports/ILlmTextGenerator.ts'],
  [
    'src/application/use-cases/GenerateCoverLetter.ts',
    'src/modules/ai/application/use-cases/GenerateCoverLetter.ts',
  ],
  [
    'src/application/use-cases/GenerateWelcomeShortMessage.ts',
    'src/modules/ai/application/use-cases/GenerateWelcomeShortMessage.ts',
  ],
  ['src/domain/errors/WritingError.ts', 'src/modules/ai/domain/errors/WritingError.ts'],
  [
    'src/infrastructure/llm/VercelAiOpenAiAdapter.ts',
    'src/modules/ai/infrastructure/llm/VercelAiOpenAiAdapter.ts',
  ],
  [
    'src/infrastructure/career/loadCareerProfile.ts',
    'src/modules/ai/infrastructure/career/loadCareerProfile.ts',
  ],
  ['src/presentation/http/writingRouter.ts', 'src/modules/ai/presentation/http/writingRouter.ts'],
  [
    'src/application/ports/IAutoApplyAdapter.ts',
    'src/modules/autoApply/application/ports/IAutoApplyAdapter.ts',
  ],
  ['src/application/ports/IMcpClient.ts', 'src/modules/autoApply/application/ports/IMcpClient.ts'],
  [
    'src/application/use-cases/AutoApplySimplifyJobs.ts',
    'src/modules/autoApply/application/use-cases/AutoApplySimplifyJobs.ts',
  ],
  ['src/domain/errors/AutoApplyError.ts', 'src/modules/autoApply/domain/errors/AutoApplyError.ts'],
  ['src/domain/types/AutoApplyResult.ts', 'src/modules/autoApply/domain/types/AutoApplyResult.ts'],
  [
    'src/infrastructure/simplify/SimplifyAutoApplyAdapter.ts',
    'src/modules/autoApply/infrastructure/simplify/SimplifyAutoApplyAdapter.ts',
  ],
  [
    'src/infrastructure/simplify/SimplifyToolRegistry.ts',
    'src/modules/autoApply/infrastructure/simplify/SimplifyToolRegistry.ts',
  ],
  [
    'src/infrastructure/simplify/simplify.schemas.ts',
    'src/modules/autoApply/infrastructure/simplify/simplify.schemas.ts',
  ],
  ['src/infrastructure/mcp/McpClient.ts', 'src/modules/autoApply/infrastructure/mcp/McpClient.ts'],
  [
    'src/infrastructure/mcp/auth/OAuthProvider.ts',
    'src/modules/autoApply/infrastructure/mcp/auth/OAuthProvider.ts',
  ],
  [
    'src/infrastructure/mcp/auth/OAuthTokenStorage.ts',
    'src/modules/autoApply/infrastructure/mcp/auth/OAuthTokenStorage.ts',
  ],
  [
    'src/presentation/cli/printClientMetadata.ts',
    'src/modules/autoApply/presentation/cli/printClientMetadata.ts',
  ],
  ['src/config/environment.ts', 'src/platform/config/environment.ts'],
  ['src/infrastructure/logging/logger.ts', 'src/platform/logging/logger.ts'],
  [
    'src/infrastructure/persistence/sequelize/sequelize.ts',
    'src/platform/persistence/sequelize.ts',
  ],
  ['src/infrastructure/util/sleep.ts', 'src/platform/util/sleep.ts'],
  ['src/application/util/semaphore.ts', 'src/platform/util/semaphore.ts'],
  ['src/presentation/http/createHttpApp.ts', 'src/platform/http/createHttpApp.ts'],
];

function toPosix(p) {
  return p.split(sep).join('/');
}

function walkTs(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTs(p, out);
    else if (name.endsWith('.ts')) out.push(p);
  }
  return out;
}

/** old abs → new abs */
const oldToNew = new Map();
/** new abs → old abs */
const newToOld = new Map();

for (const [from, to] of moves) {
  const o = resolve(root, from);
  const n = resolve(root, to);
  oldToNew.set(o, n);
  newToOld.set(n, o);
}

const oldAdaptersRoot = resolve(root, 'src/infrastructure/discovery/adapters');
const newAdaptersRoot = resolve(root, 'src/modules/discovery/infrastructure/adapters');
for (const newFile of walkTs(newAdaptersRoot)) {
  const rel = relative(newAdaptersRoot, newFile);
  const oldFile = join(oldAdaptersRoot, rel);
  oldToNew.set(oldFile, newFile);
  newToOld.set(newFile, oldFile);
}

function currentToLogicalOld(currentAbs) {
  return newToOld.get(currentAbs) ?? currentAbs;
}

function mapOldTargetToNew(oldTargetAbs) {
  if (oldToNew.has(oldTargetAbs)) return oldToNew.get(oldTargetAbs);
  // Unmoved file
  if (existsSync(oldTargetAbs)) return oldTargetAbs;
  return null;
}

function relativeImport(fromFile, targetTs) {
  let rel = relative(dirname(fromFile), targetTs);
  rel = toPosix(rel);
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel.replace(/\.ts$/, '.js');
}

function rewriteFile(filePath) {
  const original = readFileSync(filePath, 'utf8');
  const logicalOldImporter = currentToLogicalOld(filePath);
  let text = original;
  const re =
    /(from\s+|import\s*\(\s*|export\s+\*\s+from\s+)(['"])(\.[^'"]+)\2/g;

  text = text.replace(re, (full, prefix, quote, spec) => {
    if (!spec.startsWith('.')) return full;
    const withoutJs = spec.replace(/\.js$/, '.ts');
    const oldResolved = resolve(dirname(logicalOldImporter), withoutJs);
    const newTarget = mapOldTargetToNew(oldResolved);
    if (!newTarget) return full;
    const nextSpec = relativeImport(filePath, newTarget);
    if (nextSpec === spec && existsSync(resolve(dirname(filePath), withoutJs))) {
      return full;
    }
    return `${prefix}${quote}${nextSpec}${quote}`;
  });

  if (text !== original) {
    writeFileSync(filePath, text);
    return true;
  }
  return false;
}

let changed = 0;
for (const r of [join(root, 'src'), join(root, 'tests')]) {
  for (const f of walkTs(r)) {
    if (rewriteFile(f)) {
      changed += 1;
      console.log('rewrote', toPosix(relative(root, f)));
    }
  }
}
console.log('files changed:', changed);
