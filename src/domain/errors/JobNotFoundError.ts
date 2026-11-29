export class JobNotFoundError extends Error {
  readonly code = 'JOB_NOT_FOUND' as const;

  constructor(readonly jobId: string) {
    super(`Job not found: ${jobId}`);
    this.name = 'JobNotFoundError';
  }
}
