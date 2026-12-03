import { readFileSync } from 'node:fs';

/** Reads and trims the career bio file. Returns empty string if missing/unreadable. */
export function loadCareerProfile(filePath: string): string {
  try {
    return readFileSync(filePath, 'utf8').trim();
  } catch {
    return '';
  }
}
