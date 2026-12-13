import { logger } from '../../../../platform/logging/logger.js';
import { sleep } from '../../../../platform/util/sleep.js';
import type { DiscoverLogLevel } from '../runs/DiscoverRunRegistry.js';

type ProgressSink = (line: string, level?: DiscoverLogLevel) => void;

let progressSink: ProgressSink | undefined;

/** Wire Ops/CLI run log; cleared when the run finishes. */
export function setDiscoveryProgressSink(sink: ProgressSink | undefined): void {
  progressSink = sink;
}

/** Append to the active run log only (no docker logger). */
export function appendDiscoveryProgress(
  line: string,
  level: DiscoverLogLevel = 'info'
): void {
  progressSink?.(line, level);
}

/** Summarized discover step line → docker logger + optional run sink. */
export function reportDiscoveryProgress(
  line: string,
  fields?: Record<string, unknown>,
  level: DiscoverLogLevel = 'info'
): void {
  if (fields && Object.keys(fields).length > 0) {
    logger.info(fields, line);
  } else {
    logger.info(line);
  }
  appendDiscoveryProgress(line, level);
}

export async function sleepWithLog(
  ms: number,
  signal: AbortSignal | undefined,
  ctx: { source: string; unit?: string }
): Promise<void> {
  if (ms <= 0) return;
  const unit = ctx.unit ? ` unit=${ctx.unit}` : '';
  reportDiscoveryProgress(`sleep ${ms}ms source=${ctx.source}${unit}`, {
    source: ctx.source,
    unit: ctx.unit,
    ms,
  });
  await sleep(ms, signal);
}

export function logBoardFetch(
  source: string,
  unit: string,
  fetched: number
): void {
  reportDiscoveryProgress(`${source} board=${unit} fetched=${fetched}`, {
    source,
    unit,
    fetched,
  });
}
