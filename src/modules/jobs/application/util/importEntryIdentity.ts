/** Short identity fields from a raw entry for log context (no full payload). */
export function importEntryIdentity(raw: unknown): {
  title?: string;
  company?: string;
  applicationUrl?: string;
} {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const record = raw as Record<string, unknown>;
  return {
    ...(typeof record.title === 'string' ? { title: record.title } : {}),
    ...(typeof record.company === 'string' ? { company: record.company } : {}),
    ...(typeof record.applicationUrl === 'string'
      ? { applicationUrl: record.applicationUrl }
      : {}),
  };
}
