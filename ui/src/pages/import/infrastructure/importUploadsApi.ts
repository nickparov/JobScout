import {
  fetchImportUpload,
  fetchImportUploads,
  type JsonImportUploadDetail,
  type JsonImportUploadSummary,
} from '../../../api';

export type {
  JsonImportUploadDetail,
  JsonImportUploadSummary,
};

export async function loadImportUploadList(
  limit = 50
): Promise<JsonImportUploadSummary[]> {
  const { items } = await fetchImportUploads(limit);
  return items;
}

export function loadImportUploadDetail(
  id: string
): Promise<JsonImportUploadDetail> {
  return fetchImportUpload(id);
}
