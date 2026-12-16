import { createHash } from 'node:crypto';

export type NormalizedImportUrl = {
  /** Destination apply URL after LinkedIn unwrap (when applicable). */
  applicationUrl: string;
  /** Original input when it differed from applicationUrl. */
  sourceUrl?: string;
  /** True when LinkedIn safety/go wrapper was unwrapped. */
  unwrapped: boolean;
};

/** Stable external id for EXTERNAL imports — sha256 of the apply URL, truncated. */
export function externalIdForUrl(applicationUrl: string): string {
  return createHash('sha256').update(applicationUrl).digest('hex').slice(0, 32);
}

function isHttpUrl(value: URL): boolean {
  return value.protocol === 'http:' || value.protocol === 'https:';
}

function isLinkedInSafetyGo(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  if (host !== 'linkedin.com' && host !== 'www.linkedin.com') return false;
  return parsed.pathname === '/safety/go' || parsed.pathname.startsWith('/safety/go/');
}

/**
 * Validate and normalize an imported URL string.
 * LinkedIn `/safety/go?url=…` wrappers unwrap to the nested destination.
 */
export function normalizeImportUrl(raw: string): NormalizedImportUrl | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (!isHttpUrl(parsed)) return null;

  if (isLinkedInSafetyGo(parsed)) {
    const nested = parsed.searchParams.get('url');
    if (!nested) return null;
    let destination: URL;
    try {
      destination = new URL(nested);
    } catch {
      return null;
    }
    if (!isHttpUrl(destination)) return null;
    const applicationUrl = destination.toString();
    if (applicationUrl === trimmed) {
      return { applicationUrl, unwrapped: false };
    }
    return {
      applicationUrl,
      sourceUrl: trimmed,
      unwrapped: true,
    };
  }

  return { applicationUrl: parsed.toString(), unwrapped: false };
}

export function companyFromApplicationUrl(applicationUrl: string): string {
  try {
    const host = new URL(applicationUrl).hostname.toLowerCase();
    return host.replace(/^www\./, '') || 'unknown';
  } catch {
    return 'unknown';
  }
}
