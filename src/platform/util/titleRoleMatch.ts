/**
 * Shared pure title / role matching used by discovery filtering and auto-apply.
 * Keep criteria here only when multiple features need the same rules.
 */

function normalize(value: string | undefined): string {
  return (value ?? '').toLowerCase().trim();
}

/**
 * Normalize role titles/keywords so compound variants match:
 * "Front End" / "Front-End" ↔ "Frontend", "Full Stack" ↔ "Fullstack", etc.
 */
export function normalizeRoleText(value: string | undefined): string {
  let text = normalize(value);
  if (!text) return '';
  text = text.replace(/[-_/]+/g, ' ');
  text = text.replace(/[^\w\s]+/g, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  text = text
    .replace(/\bfront\s+end\b/g, 'frontend')
    .replace(/\bfull\s+stack\b/g, 'fullstack')
    .replace(/\bback\s+end\b/g, 'backend');
  return text;
}

/** Levels / tracks we do not want (Lead is allowed). */
const EXCLUDED_TITLE_PATTERNS: RegExp[] = [
  /\bstaff\b/,
  /\bprincipal\b/,
  /\bdistinguished\b/,
  /\bfellow\b/,
  /\bdirector\b/,
  /\bmanager\b/,
  /\bvp\b/,
  /\bvice\s+president\b/,
  /\bhead\s+of\b/,
  /\barchitect\b/,
];

export function titleHasExcludedLevel(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized) return false;
  return EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function hasEngineerOrDeveloper(normalizedTitle: string): boolean {
  return /\b(engineer|developer)\b/.test(normalizedTitle);
}

/** Exact titles (after normalizeRoleText) allowed beyond Frontend/Fullstack/React/JS-TS tracks. */
const EXACT_ALLOWED_TITLES = new Set([
  'software engineer',
  'senior software engineer',
  'forward deployed engineer',
  'forward deployed software engineer',
]);

/**
 * Target IC tracks: Frontend, Full-Stack, React, or JS/TS engineer/developer,
 * plus a small exact-title allowlist (Software Engineer / Forward Deployed …).
 */
export function titleMatchesTargetRole(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized || !hasEngineerOrDeveloper(normalized)) return false;

  if (EXACT_ALLOWED_TITLES.has(normalized)) return true;

  if (/\bfrontend\b/.test(normalized)) return true;
  if (/\bfullstack\b/.test(normalized)) return true;
  if (/\breact\b/.test(normalized)) return true;
  if (/\b(javascript|typescript)\b/.test(normalized)) return true;
  if (/\bjs\b/.test(normalized) || /\bts\b/.test(normalized)) return true;
  return false;
}

/** @deprecated Prefer titleMatchesTargetRole; kept for call sites that still pass keywords. */
export function titleMatchesKeywords(title: string, _keywords: string[]): boolean {
  return titleMatchesTargetRole(title);
}
