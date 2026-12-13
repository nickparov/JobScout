export type RunLogLevel = 'info' | 'warn' | 'error';

export type RunHistoryEvent = {
  id: string;
  seq: number;
  createdAt: string;
  level: RunLogLevel;
  title: string;
  subtitle?: string;
  message: string;
  payload?: Record<string, unknown> | null;
};

export type RunHistoryListItem = {
  id: string;
  status: string;
  statusLabel: string;
  startedAtLabel: string;
  label: string;
  metricsLabel: string;
};
