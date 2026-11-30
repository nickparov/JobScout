/**
 * Read-only public job page fetcher for inspectJobPage.
 *
 * Steps:
 * 1. Validate URL (https preferred, deny credentials / private hosts / SSRF).
 * 2. Follow a bounded number of redirects, re-validating each target.
 * 3. Cap response size; prefer JobPosting JSON-LD; fall back to visible text.
 *
 * Does not run page JavaScript or submit forms. No headless browser.
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface PublicJobPageResult {
  url: string;
  finalUrl: string;
  status: 'VERIFIED' | 'UNVERIFIED' | 'ACCESS_RESTRICTED';
  title?: string | undefined;
  company?: string | undefined;
  location?: string | undefined;
  description?: string | undefined;
  applicationUrl?: string | undefined;
  postedAt?: string | undefined;
  limitations: string[];
}

const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 5;
const DEFAULT_TIMEOUT_MS = 15_000;

function isPrivateIp(ip: string): boolean {
  if (ip === '::1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) {
    return true;
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const a = parts[0] ?? 0;
  const b = parts[1] ?? 0;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http/https URLs are allowed');
  }
  if (url.username || url.password) {
    throw new Error('Credentials in URLs are not allowed');
  }
  const hostname = url.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Private hostnames are not allowed');
  }

  const addresses =
    isIP(hostname) !== 0
      ? [hostname]
      : (await lookup(hostname, { all: true })).map((a) => a.address);

  for (const address of addresses) {
    if (isPrivateIp(address)) {
      throw new Error(`Private/link-local address blocked: ${address}`);
    }
  }
  return url;
}

function extractJsonLdJobs(html: string): Array<Record<string, unknown>> {
  const jobs: Array<Record<string, unknown>> = [];
  const scriptRe =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const raw = match[1]?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const obj = item as Record<string, unknown>;
        const type = obj['@type'];
        const types = Array.isArray(type) ? type : [type];
        if (types.some((t) => String(t).toLowerCase() === 'jobposting')) {
          jobs.push(obj);
        }
        if (Array.isArray(obj['@graph'])) {
          for (const node of obj['@graph'] as unknown[]) {
            if (!node || typeof node !== 'object') continue;
            const n = node as Record<string, unknown>;
            const nt = n['@type'];
            const ntypes = Array.isArray(nt) ? nt : [nt];
            if (ntypes.some((t) => String(t).toLowerCase() === 'jobposting')) {
              jobs.push(n);
            }
          }
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }
  return jobs;
}

function textContent(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12_000);
}

function pickString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

export class PublicJobPageReader {
  constructor(private readonly timeoutMs = DEFAULT_TIMEOUT_MS) {}

  async read(
    rawUrl: string,
    signal?: AbortSignal
  ): Promise<PublicJobPageResult> {
    const limitations: string[] = [];
    let current = await assertPublicHttpUrl(rawUrl);
    let redirects = 0;
    let response: Response | undefined;

    while (redirects <= MAX_REDIRECTS) {
      const controller = new AbortController();
      const onAbort = () => controller.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => controller.abort(), this.timeoutMs);
      try {
        response = await fetch(current.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            Accept: 'text/html,application/xhtml+xml,application/json',
            'User-Agent': 'JobScoutDiscoveryBot/1.0',
          },
        });
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }

      if (
        response.status >= 300 &&
        response.status < 400 &&
        response.headers.get('location')
      ) {
        const next = new URL(
          response.headers.get('location')!,
          current
        ).toString();
        current = await assertPublicHttpUrl(next);
        redirects += 1;
        continue;
      }
      break;
    }

    if (!response) {
      return {
        url: rawUrl,
        finalUrl: current.toString(),
        status: 'ACCESS_RESTRICTED',
        limitations: ['No response'],
      };
    }

    if (response.status === 401 || response.status === 403 || response.status === 404) {
      return {
        url: rawUrl,
        finalUrl: current.toString(),
        status: 'ACCESS_RESTRICTED',
        limitations: [`HTTP ${response.status}`],
      };
    }

    if (!response.ok) {
      return {
        url: rawUrl,
        finalUrl: current.toString(),
        status: 'UNVERIFIED',
        limitations: [`HTTP ${response.status}`],
      };
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('application/json') &&
      !contentType.includes('text/plain')
    ) {
      limitations.push(`Unexpected content-type: ${contentType}`);
      return {
        url: rawUrl,
        finalUrl: current.toString(),
        status: 'UNVERIFIED',
        limitations,
      };
    }

    const buf = Buffer.from(await response.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) {
      limitations.push('Response truncated by size limit');
    }
    const body = buf.subarray(0, MAX_BYTES).toString('utf8');

    const jsonLd = extractJsonLdJobs(body);
    const first = jsonLd[0];
    const title =
      pickString(first?.title) ??
      body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim();
    const company =
      pickString(
        first?.hiringOrganization &&
          typeof first.hiringOrganization === 'object'
          ? (first.hiringOrganization as { name?: unknown }).name
          : undefined
      ) ?? undefined;
    const description =
      pickString(first?.description)?.replace(/<[^>]+>/g, ' ').slice(0, 12_000) ??
      textContent(body);
    const applicationUrl =
      pickString(first?.url) ??
      pickString(first?.applicationUrl) ??
      current.toString();
    const location =
      pickString(
        first?.jobLocation && typeof first.jobLocation === 'object'
          ? (first.jobLocation as { address?: { addressLocality?: unknown } })
              .address?.addressLocality
          : undefined
      ) ?? undefined;
    const postedAt = pickString(first?.datePosted);

    if (!first) {
      limitations.push('No JobPosting JSON-LD found; used visible text heuristics');
    }

    return {
      url: rawUrl,
      finalUrl: current.toString(),
      status: first || title ? 'VERIFIED' : 'UNVERIFIED',
      ...(title ? { title } : {}),
      ...(company ? { company } : {}),
      ...(location ? { location } : {}),
      ...(description ? { description } : {}),
      ...(applicationUrl ? { applicationUrl } : {}),
      ...(postedAt ? { postedAt } : {}),
      limitations,
    };
  }
}
