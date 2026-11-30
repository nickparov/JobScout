/**
 * Live web search via OpenAI Responses hosted web_search (IWebSearchProvider).
 *
 * Steps:
 * 1. Force toolChoice web_search on a nested generateText call (not the main agent).
 * 2. Fail if the provider did not actually execute a search.
 * 3. Collect URL sources into bounded candidates with fresh evidenceRef ids.
 *
 * Used only by the searchWeb agent tool; keeps search measurable and evidence-backed.
 */
import { createOpenAI } from '@ai-sdk/openai';
import { generateText } from 'ai';
import { randomUUID } from 'node:crypto';
import type {
  IWebSearchProvider,
  WebSearchCandidate,
  WebSearchRequest,
  WebSearchResult,
} from '../../application/ports/IWebSearchProvider.js';

export interface OpenAiWebSearchProviderOptions {
  apiKey: string;
  model: string;
}

function normalizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export class OpenAiWebSearchProvider implements IWebSearchProvider {
  private readonly openai;

  constructor(private readonly options: OpenAiWebSearchProviderOptions) {
    this.openai = createOpenAI({ apiKey: options.apiKey });
  }

  async search(
    input: WebSearchRequest,
    signal: AbortSignal
  ): Promise<WebSearchResult> {
    const limitations: string[] = [];
    if (input.freshnessPreferenceDays != null) {
      limitations.push(
        'freshnessPreferenceDays is advisory only; verify posting dates separately'
      );
    }

    const webSearchTool = this.openai.tools.webSearch({
      externalWebAccess: true,
      searchContextSize: 'medium',
      ...(input.allowedDomains && input.allowedDomains.length > 0
        ? { filters: { allowedDomains: input.allowedDomains.slice(0, 100) } }
        : {}),
    });

    const result = await generateText({
      model: this.openai(this.options.model),
      tools: {
        web_search: webSearchTool,
      },
      toolChoice: { type: 'tool', toolName: 'web_search' },
      prompt: [
        'Search the live web for current job postings matching this query.',
        'Return useful posting titles and employer career URLs when available.',
        `Query: ${input.query}`,
        `Prefer at most ${input.limit} distinct posting or career-page URLs.`,
        input.freshnessPreferenceDays != null
          ? `Prefer postings from roughly the last ${input.freshnessPreferenceDays} days when possible.`
          : '',
      ]
        .filter(Boolean)
        .join('\n'),
      abortSignal: signal,
    });

    const searchToolResults = result.toolResults.filter(
      (tr) => tr.toolName === 'web_search'
    );
    const searchExecuted = searchToolResults.length > 0;
    if (!searchExecuted) {
      throw new Error(
        'Web search failed: provider did not execute a hosted web_search call'
      );
    }

    const seen = new Set<string>();
    const candidates: WebSearchCandidate[] = [];

    for (const source of result.sources ?? []) {
      if (source.sourceType !== 'url' || !('url' in source)) continue;
      const url = normalizeUrl(String(source.url));
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const title =
        'title' in source && typeof source.title === 'string'
          ? source.title
          : undefined;
      candidates.push({
        evidenceRef: `web:${randomUUID()}`,
        url,
        ...(title ? { title } : {}),
      });
      if (candidates.length >= input.limit) break;
    }

    if (candidates.length < input.limit) {
      for (const tr of searchToolResults) {
        const output = tr.output as {
          sources?: Array<{ type?: string; url?: string }>;
          action?: { query?: string };
        };
        for (const src of output.sources ?? []) {
          if (!src.url) continue;
          const url = normalizeUrl(src.url);
          if (!url || seen.has(url)) continue;
          seen.add(url);
          const summary = output.action?.query
            ? `Matched query: ${output.action.query}`
            : undefined;
          candidates.push({
            evidenceRef: `web:${randomUUID()}`,
            url,
            ...(summary ? { summary } : {}),
          });
          if (candidates.length >= input.limit) break;
        }
        if (candidates.length >= input.limit) break;
      }
    }

    return {
      candidates,
      limitations,
      searchExecuted: true,
      ...(result.usage?.inputTokens != null || result.usage?.outputTokens != null
        ? {
            usage: {
              ...(result.usage.inputTokens != null
                ? { inputTokens: result.usage.inputTokens }
                : {}),
              ...(result.usage.outputTokens != null
                ? { outputTokens: result.usage.outputTokens }
                : {}),
            },
          }
        : {}),
    };
  }
}
