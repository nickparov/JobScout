import { useCallback, useEffect, useRef, type MouseEvent } from 'react';

const CLICK_WINDOW_MS = 400;

// Count clicks per row; two clicks inside the window select the row, then reset.
export function useRowDoubleClickSelect(onSelect: (id: string) => void) {
  const countsRef = useRef(new Map<string, number>());
  const timersRef = useRef(new Map<string, number>());

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  return useCallback(
    (jobId: string, event: MouseEvent<HTMLTableRowElement>) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('a, button, input, label, .actions')) return;

      const counts = countsRef.current;
      const timers = timersRef.current;
      const pending = timers.get(jobId);
      if (pending !== undefined) window.clearTimeout(pending);

      const next = (counts.get(jobId) ?? 0) + 1;
      if (next >= 2) {
        counts.delete(jobId);
        timers.delete(jobId);
        onSelect(jobId);
        return;
      }

      counts.set(jobId, next);
      timers.set(
        jobId,
        window.setTimeout(() => {
          counts.delete(jobId);
          timers.delete(jobId);
        }, CLICK_WINDOW_MS)
      );
    },
    [onSelect]
  );
}
