export type DiscoverRunsLoadStatus =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };
