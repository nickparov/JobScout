import { readFile } from 'node:fs/promises';

/** Shared CLI/API input: file path or uploaded JSON text. */
export interface ImportRawJsonInput {
  filePath?: string;
  /** Raw JSON text (API uploads). Exactly one of filePath / content required. */
  content?: string;
  /** Override upload-history label when using content (default: `upload`). */
  label?: string;
}

/** Load import JSON from exactly one of filePath or content. */
export async function resolveImportRawJson(
  input: ImportRawJsonInput
): Promise<{ raw: string; label: string }> {
  const hasPath = Boolean(input.filePath);
  const hasContent = input.content !== undefined;

  if (hasPath === hasContent) {
    throw new Error('Provide exactly one of filePath or content');
  }

  if (hasContent) {
    const label =
      typeof input.label === 'string' && input.label.trim().length > 0
        ? input.label.trim()
        : 'upload';
    return { raw: input.content as string, label };
  }

  const filePath = input.filePath as string;
  return { raw: await readFile(filePath, 'utf8'), label: filePath };
}
