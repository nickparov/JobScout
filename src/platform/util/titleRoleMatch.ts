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

/** Levels / tracks we do not want (Mid, Senior, Lead IC are allowed; no Junior/Intern or Staff+). */
const EXCLUDED_TITLE_PATTERNS: RegExp[] = [
  // Above Senior/Lead IC or management tracks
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
  // Junior / entry / intern levels
  /\bintern(ship)?\b/,
  /\bco\s+op\b/,
  /\bjunior\b/,
  /\bjr\b/,
  /\bentry\s+level\b/,
  /\bnew\s+grad\b/,
  /\bgraduate\b/,
  /\bapprentice\b/,
  /\bassociate\b/,
  /\b(engineer|developer)\s+(i|1)\b/,
  // Non-web / non-target engineering tracks
  /\breact\s+native\b/,
  /\b(ios|android|mobile)\b/,
  /\b(qa|sdet|test|quality\s+assurance)\b/,
  /\b(devops|sre|site\s+reliability|infrastructure|platform\s+ops)\b/,
  /\b(embedded|firmware|hardware)\b/,
  /\b(sales|solutions|support|customer)\s+(engineer|developer)\b/,
];

export function titleHasExcludedLevel(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized) return false;
  return EXCLUDED_TITLE_PATTERNS.some((pattern) => pattern.test(normalized));
}

function hasEngineerOrDeveloper(normalizedTitle: string): boolean {
  return /\b(engineer|developer)\b/.test(normalizedTitle);
}

/** Exact titles (after normalizeRoleText) allowed beyond Frontend/Fullstack/React/Node/JS-TS tracks. */
const EXACT_ALLOWED_TITLES = new Set([
  'software engineer',
  'senior software engineer',
  'lead software engineer',
  'software developer',
  'senior software developer',
  'software engineer ii',
  'software engineer iii',
  'software engineer 2',
  'software engineer 3',
  'forward deployed engineer',
  'forward deployed software engineer',
]);

/**
 * Target IC tracks: Frontend, Full-Stack, React, Node.js, Next.js, UI/Web/Product,
 * or JS/TS engineer/developer, plus exact Mid/Senior/Lead Software Engineer titles.
 */
export function titleMatchesTargetRole(title: string): boolean {
  const normalized = normalizeRoleText(title);
  if (!normalized || !hasEngineerOrDeveloper(normalized)) return false;

  if (EXACT_ALLOWED_TITLES.has(normalized)) return true;

  if (/\bfrontend\b/.test(normalized)) return true;
  if (/\bfullstack\b/.test(normalized)) return true;
  if (/\breact\b/.test(normalized)) return true;
  if (/\bnode(\s*js)?\b/.test(normalized)) return true;
  if (/\bnext(\s*js)?\b/.test(normalized)) return true;
  if (/\b(ui|web|product)\b/.test(normalized)) return true;
  if (/\b(javascript|typescript)\b/.test(normalized)) return true;
  if (/\bjs\b/.test(normalized) || /\bts\b/.test(normalized)) return true;
  return false;
}

/** @deprecated Prefer titleMatchesTargetRole; kept for call sites that still pass keywords. */
export function titleMatchesKeywords(title: string, _keywords: string[]): boolean {
  return titleMatchesTargetRole(title);
}
