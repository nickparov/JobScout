export class WritingConfigError extends Error {
  readonly code = 'WRITING_CONFIG' as const;
  readonly statusCode = 503;

  constructor(message: string) {
    super(message);
    this.name = 'WritingConfigError';
  }
}

export class LlmGenerationError extends Error {
  readonly code = 'LLM_GENERATION' as const;
  readonly statusCode = 502;

  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'LlmGenerationError';
  }
}
