import {
  fetchImportUpload,
  fetchImportUploads,
  type JsonImportUploadDetail,
  type JsonImportUploadEvent,
  type JsonImportUploadSummary,
} from '../../../api';

export type {
  JsonImportUploadDetail,
  JsonImportUploadEvent,
  JsonImportUploadSummary,
};

export async function loadImportUploadList(
  limit = 50
): Promise<JsonImportUploadSummary[]> {
  const { runs } = await fetchImportUploads(limit);
  return runs;
}

export function loadImportUploadDetail(
  id: string
): Promise<JsonImportUploadDetail> {
  return fetchImportUpload(id);
}
