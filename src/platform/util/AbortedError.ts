/** Thrown when an abort signal cancels a platform wait/helper (e.g. sleep). */
export class AbortedError extends Error {
  constructor(message = 'Operation cancelled', options?: { cause?: unknown }) {
    super(message, options?.cause !== undefined ? { cause: options.cause } : undefined);
    this.name = 'AbortedError';
  }
}
