export type DataRecord = Record<string, unknown>;
export type CollectionInfo = { path: string; label: string; rowCount: number };
export type DocumentModel = {
  format: "json" | "csv";
  sourcePath: string;
  documentEtag?: string;
  draftPolicies?: Record<string, {flag:string; key:string; enabled?:string}>;
  root: unknown;
  rootKind: "array" | "object";
  collections: CollectionInfo[];
  metadata?: { key: string; summary: string }[];
  rootCollectionKind?: "record-map";
  rootKeyField?: string;
};

export {
  addField,
  addRow,
  rememberDraftInsertion,
  buildDocumentModel,
  deleteField,
  deleteRow,
  duplicateRow,
  getCollectionFields,
  getMainColumns,
  getNestedFields,
  getRows,
  reorderRows,
  setCellValue,
  setNestedValue,
  summarizeNested,
} from "../document-model.mjs";

export function displayConfigKey(path: string, collectionPath: string, fieldName: string, suffix: string): string {
  return `data-editor:${path}:${collectionPath}:${fieldName}:${suffix}`;
}
