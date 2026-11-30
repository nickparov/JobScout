/**
 * Live smoke: proves OpenAI hosted web_search executes and returns source URLs.
 * Usage: npx tsx scripts/smoke-web-search.ts
 */
import { loadEnvironment } from '../src/config/environment.js';
import { OpenAiWebSearchProvider } from '../src/infrastructure/web/OpenAiWebSearchProvider.js';

async function main(): Promise<void> {
  const env = loadEnvironment();
  if (!env.OPENAI_API_KEY) {
    console.error('OPENAI_API_KEY is required');
    process.exitCode = 1;
    return;
  }

  const provider = new OpenAiWebSearchProvider({
    apiKey: env.OPENAI_API_KEY,
    model: env.OPENAI_MODEL,
  });

  const ac = new AbortController();
  const result = await provider.search(
    {
      query: 'Chicago hybrid React TypeScript software engineer jobs',
      limit: 5,
    },
    ac.signal
  );

  console.log(
    JSON.stringify(
      {
        searchExecuted: result.searchExecuted,
        candidateCount: result.candidates.length,
        candidates: result.candidates,
        limitations: result.limitations,
        usage: result.usage,
      },
      null,
      2
    )
  );

  if (!result.searchExecuted) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
