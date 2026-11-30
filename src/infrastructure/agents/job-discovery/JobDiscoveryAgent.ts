/**
 * Infrastructure adapter for IJobDiscoveryAgent.
 *
 * High-level steps in run():
 * 1. Build the tool set closed over this run's DiscoveryRunContext.
 * 2. Build system instructions (career profile + target + optional objective).
 * 3. Create AI SDK ToolLoopAgent with stopWhen (max steps / finishDiscovery / budgets).
 * 4. Kick off generate() with search criteria in the user prompt.
 * 5. Account token usage back onto the run context.
 *
 * Search strategy is model-driven; budgets and stop reasons stay in DiscoveryRunContext.
 */
import { createOpenAI } from '@ai-sdk/openai';
import { ToolLoopAgent, isStepCount, hasToolCall } from 'ai';
import type {
  IJobDiscoveryAgent,
  JobDiscoveryAgentRunInput,
  JobDiscoveryAgentRunResult,
} from '../../../application/ports/IJobDiscoveryAgent.js';
import type { IJobDiscoveryAdapter } from '../../../application/ports/IJobDiscoveryAdapter.js';
import type { IJobFitEvaluator } from '../../../application/ports/IJobFitEvaluator.js';
import type { IJobRepository } from '../../../application/ports/IJobRepository.js';
import type { IWebSearchProvider } from '../../../application/ports/IWebSearchProvider.js';
import { JobFilteringService } from '../../../application/services/JobFilteringService.js';
import type { PublicJobPageReader } from '../../web/PublicJobPageReader.js';
import { buildDiscoveryInstructions } from './discovery.instructions.js';
import { createDiscoveryTools } from './createDiscoveryTools.js';
import {
  formatProgressBrief,
  summarizeToolInput,
  summarizeToolOutput,
} from './discoveryAgentLog.js';

export interface JobDiscoveryAgentOptions {
  apiKey: string;
  model: string;
  webSearch: IWebSearchProvider;
  pageReader: PublicJobPageReader;
  fitEvaluator: IJobFitEvaluator;
  adapters: IJobDiscoveryAdapter[];
  repository: IJobRepository;
  filtering?: JobFilteringService;
}

export class JobDiscoveryAgent implements IJobDiscoveryAgent {
  private readonly openai;
  private readonly filtering: JobFilteringService;

  constructor(private readonly options: JobDiscoveryAgentOptions) {
    this.openai = createOpenAI({ apiKey: options.apiKey });
    this.filtering = options.filtering ?? new JobFilteringService();
  }

  async run(input: JobDiscoveryAgentRunInput): Promise<JobDiscoveryAgentRunResult> {
    const { ctx, criteria } = input;

    // Step 1 — tools for this run only
    const tools = createDiscoveryTools({
      ctx,
      webSearch: this.options.webSearch,
      pageReader: this.options.pageReader,
      fitEvaluator: this.options.fitEvaluator,
      adapters: this.options.adapters,
      repository: this.options.repository,
      criteria,
      filtering: this.filtering,
    });

    // Steps 2–3 — instructions + loop controls
    const agent = new ToolLoopAgent({
      model: this.openai(this.options.model),
      instructions: buildDiscoveryInstructions({
        careerProfile: ctx.careerProfile,
        targetNewActionableJobs: ctx.config.targetNewActionableJobs,
        workplaceTypes: criteria.workplaceTypes,
        locationScope: criteria.locationScope,
        ...(ctx.objective ? { objective: ctx.objective } : {}),
      }),
      tools,
      stopWhen: [
        isStepCount(ctx.config.maxAgentSteps),
        hasToolCall('finishDiscovery'),
        () => ctx.shouldStopLoop(),
      ],
    });

    // Step 4 — start the autonomous loop
    const prompt = [
      'Start agentic job discovery.',
      `Base location preference: ${criteria.location}`,
      `Workplace types: ${criteria.workplaceTypes.join(', ')}`,
      `Location scope: ${criteria.locationScope}`,
      `Nationwide remote acceptance: ${criteria.includeNationwideRemote ? 'yes' : 'no'}`,
      `Keywords: ${criteria.keywords.join('; ')}`,
      ctx.dryRun ? 'DRY RUN: do not expect DB writes; register will report WOULD_* outcomes.' : '',
      'Required before normal completion: at least one searchWeb and one searchDiscoverySource when adapters exist.',
      'After inspecting or retrieving postings, call evaluateJobFit with job description fields, then registerDiscoveredJobs.',
      'Do not stop with text only while below the PENDING target if budget remains; call finishDiscovery if truly stuck.',
      'Register STRONG/GOOD fits immediately; title variants (Front End ≡ Frontend) are accepted.',
    ]
      .filter(Boolean)
      .join('\n');

    const result = await agent.generate({
      prompt,
      abortSignal: ctx.signal,
      onStepStart: ({ stepNumber }) => {
        ctx.appendLog(`step ${stepNumber + 1} started`);
      },
      onToolExecutionStart: ({ toolCall }) => {
        const args = summarizeToolInput(toolCall.input);
        ctx.appendLog(`tool ${toolCall.toolName} starting${args}`);
      },
      onToolExecutionEnd: ({ toolCall, toolOutput, toolExecutionMs }) => {
        const summary = summarizeToolOutput(toolOutput);
        ctx.appendLog(
          `tool ${toolCall.toolName} done (${Math.round(toolExecutionMs)}ms)${summary}`
        );
      },
      onStepEnd: (step) => {
        const toolNames = step.toolCalls.map((t) => t.toolName).join(', ');
        const toolsSuffix = toolNames ? ` tools=[${toolNames}]` : '';
        ctx.appendLog(
          `step ${step.stepNumber + 1} finished${toolsSuffix} (${formatProgressBrief({
            ...ctx.counters,
            dryRun: ctx.dryRun,
          })})`
        );
      },
    });

    // Step 5 — usage accounting
    ctx.addTokenUsage(result.usage?.inputTokens, result.usage?.outputTokens);

    return {
      text: result.text,
      steps: result.steps?.length ?? 0,
    };
  }
}
