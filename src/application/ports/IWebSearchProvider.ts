export interface WebSearchRequest {
  query: string;
  allowedDomains?: string[] | undefined;
  freshnessPreferenceDays?: number | undefined;
  limit: number;
}

export interface WebSearchCandidate {
  evidenceRef: string;
  url: string;
  title?: string | undefined;
  summary?: string | undefined;
}

export interface WebSearchResult {
  candidates: WebSearchCandidate[];
  limitations: string[];
  /** True when the provider executed a real hosted web_search call. */
  searchExecuted: boolean;
  usage?:
    | {
        inputTokens?: number | undefined;
        outputTokens?: number | undefined;
      }
    | undefined;
}

export interface IWebSearchProvider {
  search(input: WebSearchRequest, signal: AbortSignal): Promise<WebSearchResult>;
}
