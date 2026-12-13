export type ImportRunsLoadStatus =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };
