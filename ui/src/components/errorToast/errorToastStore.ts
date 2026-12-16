export type ErrorToastSnapshot = {
  message: string | null;
};

type Listener = () => void;

let snapshot: ErrorToastSnapshot = { message: null };
const listeners = new Set<Listener>();

function emit() {
  for (const listener of [...listeners]) listener();
}

function messageFromUnknown(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return 'Something went wrong';
}

/** Module store for top-right error toasts; safe to call from QueryClient caches. */
export const errorToastStore = {
  getSnapshot(): ErrorToastSnapshot {
    return snapshot;
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  showError(error: unknown): void {
    const next = messageFromUnknown(error);
    // Dedupe identical message while visible (polling query refetches).
    if (snapshot.message === next) return;
    snapshot = { message: next };
    emit();
  },

  dismiss(): void {
    if (snapshot.message === null) return;
    snapshot = { message: null };
    emit();
  },
};
