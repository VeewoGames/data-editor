import {readConfigurationSnapshot,verifyConfigurationWrite} from './configuration-version.mjs';
import {withOrdinaryConfigurationSave} from './ordinary-editing-admission.mjs';
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {atomicWrite} from './atomic-file.mjs';
import {withConfigWrite} from './config-write-precondition.mjs';
import { createProjectContext, displayProjectPath, resolveInsideRoot } from "./project-context.mjs";
import {
  currentRelationsVersion,
  defaultBacklinkConfigs,
  defaultPrimaryKeys,
  defaultRelationConfigs,
  defaultTitleFields,
} from "./relation-defaults.mjs";
import { syncBacklinksWithRelations } from "./model/field-role.mjs";
import { isValidCheckboxPresentation, normalizeCheckboxPresentation } from "./model/checkbox-presentation.mjs";
import { normalizeOptionDataValue } from "./multiselect-config.mjs";

export { defaultRelationConfigs };

export async function loadViewConfigSnapshot(projectContextOrRoot) {
  const context = createProjectContext(projectContextOrRoot);
  const target = resolveInsideRoot(context.projectRoot, context.sharedViewConfigPath);
  return readConfigurationSnapshot(target, normalizeViewConfig, emptyViewConfig);
}

export async function loadViewConfig(projectContextOrRoot) {
  return (await loadViewConfigSnapshot(projectContextOrRoot)).value;
}

export async function saveViewConfig(projectContextOrRoot, config, options={}) {
 const context=createProjectContext(projectContextOrRoot);
 return withOrdinaryConfigurationSave(context,{kind:'view-config'},(target,validate)=>withConfigWrite(target,{...options,validateAttempt:async()=>{await validate();await options.validateAttempt?.();}},()=>loadViewConfig(context),async()=>{
  await mkdir(path.dirname(target),{recursive:true});
  const text=JSON.stringify(normalizeViewConfig(config),null,2)+'\n';
  await atomicWrite(target,text);
  const configuration=await verifyConfigurationWrite(target,text,normalizeViewConfig,emptyViewConfig);
  return { path: displayProjectPath(context,target), configuration };
 }));
}

export function emptyViewConfig() {
  return {
    fields: {},
    titleFields: {},
    documentFiles: {},
    documentFields: {},
    primaryKeys: defaultPrimaryKeys(),
    backlinks: defaultBacklinkConfigs(),
    relations: defaultRelationConfigs(),
    relationsVersion: currentRelationsVersion,
  };
}

export function normalizeViewConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyViewConfig();
  const fields = value.fields;
  const normalizedFields = {};
  if (fields && typeof fields === "object" && !Array.isArray(fields)) {
    for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
      if (!fieldConfig || typeof fieldConfig !== "object" || Array.isArray(fieldConfig)) continue;
      const multiSelectOptionMap = fieldConfig.multiSelectOptions;
      const selectOptionMap = fieldConfig.selectOptions;
      const presentation = normalizeFieldPresentation(fieldConfig.presentation);
      const normalizedOptions = {};
      if (multiSelectOptionMap && typeof multiSelectOptionMap === "object" && !Array.isArray(multiSelectOptionMap)) {
        for (const [optionValue, optionConfig] of Object.entries(multiSelectOptionMap)) {
          if (!optionConfig || typeof optionConfig !== "object" || Array.isArray(optionConfig)) continue;
          normalizedOptions[optionValue] = {
            ...normalizeOptionDataValue(optionValue, optionConfig.dataValue),
            label: typeof optionConfig.label === "string" && optionConfig.label.trim() ? optionConfig.label : optionValue,
            color: typeof optionConfig.color === "string" && optionConfig.color.trim() ? optionConfig.color : null,
          };
        }
      }
      const normalizedSelectOptions = {};
      if (selectOptionMap && typeof selectOptionMap === "object" && !Array.isArray(selectOptionMap)) {
        for (const [optionValue, optionConfig] of Object.entries(selectOptionMap)) {
          if (!optionConfig || typeof optionConfig !== "object" || Array.isArray(optionConfig)) continue;
          normalizedSelectOptions[optionValue] = {
            ...normalizeOptionDataValue(optionValue, optionConfig.dataValue),
            label: typeof optionConfig.label === "string" && optionConfig.label.trim() ? optionConfig.label : optionValue,
            color: typeof optionConfig.color === "string" && optionConfig.color.trim() ? optionConfig.color : null,
          };
        }
      }
      const normalizedField = {
        type: fieldConfig.type === "Select" || fieldConfig.type === "Text" || fieldConfig.type === "Checkbox" || fieldConfig.type === "Document" ? fieldConfig.type : undefined,
        selectOptions: normalizedSelectOptions,
        multiSelectOptions: normalizedOptions,
      };
      if (presentation) normalizedField.presentation = presentation;
      normalizedFields[fieldKey] = normalizedField;
    }
  }

  const normalized = {
    fields: normalizedFields,
    titleFields: normalizeCollectionFields(value.titleFields),
    documentFiles: normalizeDocumentFiles(value.documentFiles),
    documentFields: normalizeDocumentFields(value.documentFields),
    primaryKeys: normalizePrimaryKeys(value.primaryKeys),
    backlinks: normalizeBacklinks(value.backlinks),
    relations: normalizeRelations(value.relations),
    relationsVersion: Number.isInteger(value.relationsVersion) ? value.relationsVersion : 0,
  };
  if (normalized.relationsVersion < currentRelationsVersion) {
    normalized.relationsVersion = currentRelationsVersion;
  }
  normalized.relations = filterDocumentFieldRelations(normalized.relations, normalized.documentFields);
  normalized.relations = filterInvalidPrimaryKeySelfRelations(normalized.relations, normalized.primaryKeys);
  normalized.backlinks = syncBacklinksWithRelations(normalized.relations, normalized.backlinks);
  return normalized;
}

export function assertValidFieldPresentations(value) {
  const fields = value?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return;
  for (const [fieldKey, fieldConfig] of Object.entries(fields)) {
    if (!fieldConfig || typeof fieldConfig !== "object" || Array.isArray(fieldConfig)) continue;
    if (!("presentation" in fieldConfig)) continue;
    const presentation = fieldConfig.presentation;
    if (!presentation || typeof presentation !== "object" || Array.isArray(presentation)) {
      throw invalidFieldPresentation(fieldKey, "必须是对象。");
    }
    const keys = Object.keys(presentation);
    if (!keys.length || keys.some((key) => key !== "label" && key !== "description" && key !== "checkbox")) {
      throw invalidFieldPresentation(fieldKey, "只能包含 label、description 或 checkbox。");
    }
    if ("checkbox" in presentation && !isValidCheckboxPresentation(presentation.checkbox)) {
      throw invalidFieldPresentation(fieldKey, "checkbox 只能包含合法十六进制 checkedColor 或 [0,1] 内有限数 checkedOpacity。");
    }
    for (const [key, limit] of [["label", 120], ["description", 2000]]) {
      if (!(key in presentation)) continue;
      const text = presentation[key];
      if (typeof text !== "string" || !text.trim() || text.trim().length > limit) {
        throw invalidFieldPresentation(fieldKey, `${key} 必须是去除首尾空白后不超过 ${limit} 个字符的文本。`);
      }
    }
  }
}

function invalidFieldPresentation(fieldKey, message) {
  return Object.assign(new Error(`字段 ${fieldKey} 的显示信息无效：${message}`), {
    code: "VIEW_CONFIG_FIELD_PRESENTATION_INVALID",
    field: fieldKey,
    status: 400,
  });
}

function normalizeFieldPresentation(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const label = normalizeFieldPresentationText(value.label, 120);
  const description = normalizeFieldPresentationText(value.description, 2000);
  const checkbox = normalizeCheckboxPresentation(value.checkbox);
  if (!label && !description && !checkbox) return undefined;
  return { ...(label ? { label } : {}), ...(description ? { description } : {}), ...(checkbox ? { checkbox } : {}) };
}

function normalizeFieldPresentationText(value, maxLength) {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized && normalized.length <= maxLength ? normalized : undefined;
}

function normalizePrimaryKeys(value) {
  return normalizeCollectionFields(value);
}

function normalizeDocumentFiles(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const [filePath, config] of Object.entries(value)) {
    const nextFilePath = normalizeNonEmptyString(filePath);
    const docRoot = normalizeNonEmptyString(config?.docRoot);
    if (!nextFilePath || !docRoot) continue;
    normalized[nextFilePath] = { docRoot };
  }
  return normalized;
}

function normalizeDocumentFields(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const [fieldKey, config] of Object.entries(value)) {
    const nextFieldKey = normalizeNonEmptyString(fieldKey);
    if (!nextFieldKey || config?.enabled !== true) continue;
    normalized[nextFieldKey] = { enabled: true };
  }
  return normalized;
}

function normalizeCollectionFields(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const [collectionKey, fieldName] of Object.entries(value)) {
    const nextCollectionKey = normalizeNonEmptyString(collectionKey);
    const nextFieldName = normalizeNonEmptyString(fieldName);
    if (!nextCollectionKey || !nextFieldName) continue;
    normalized[nextCollectionKey] = nextFieldName;
  }
  return normalized;
}

function normalizeRelations(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const [relationKey, relationConfig] of Object.entries(value)) {
    const next = normalizeRelationConfig(relationConfig);
    if (next) normalized[relationKey] = next;
  }
  return normalized;
}

function normalizeBacklinks(value) {
  const normalized = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return normalized;
  for (const [backlinkKey, backlinkConfig] of Object.entries(value)) {
    const next = normalizeBacklinkConfig(backlinkConfig);
    if (next) normalized[backlinkKey] = next;
  }
  return normalized;
}

function normalizeRelationConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const targetFile = normalizeNonEmptyString(value.targetFile);
  const targetCollection = normalizeNonEmptyString(value.targetCollection);
  const targetKey = normalizeNonEmptyString(value.targetKey);
  if (!targetFile || !targetCollection || !targetKey || (value.mode !== "single" && value.mode !== "multi")) return null;
  const titleFields = Array.isArray(value.titleFields)
    ? value.titleFields.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim())
    : [];
  return {
    targetFile,
    targetCollection,
    targetKey,
    mode: value.mode,
    titleFields: titleFields.length ? [...new Set(titleFields)] : defaultTitleFields,
    allowMissing: value.allowMissing === true,
  };
}

function normalizeBacklinkConfig(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const sourceRelation = normalizeNonEmptyString(value.sourceRelation);
  if (!sourceRelation) return null;
  return {
    sourceRelation,
    displayMode: value.displayMode === "list" ? "list" : "list",
  };
}

function filterInvalidPrimaryKeySelfRelations(relations, primaryKeys) {
  const filtered = {};
  for (const [relationKey, relationConfig] of Object.entries(relations ?? {})) {
    if (isInvalidPrimaryKeySelfRelation(relationKey, relationConfig, primaryKeys)) continue;
    filtered[relationKey] = relationConfig;
  }
  return filtered;
}

function filterDocumentFieldRelations(relations, documentFields) {
  const filtered = {};
  const documentFieldKeys = new Set(Object.keys(documentFields ?? {}));
  for (const [relationKey, relationConfig] of Object.entries(relations ?? {})) {
    if (documentFieldKeys.has(relationKey)) continue;
    filtered[relationKey] = relationConfig;
  }
  return filtered;
}

function isInvalidPrimaryKeySelfRelation(relationKey, relationConfig, primaryKeys) {
  const parsed = parseRelationKey(relationKey);
  if (!parsed) return false;
  const primaryKey = primaryKeys?.[`${parsed.sourceFile}:${parsed.sourceCollection}`];
  if (!primaryKey) return false;
  if (parsed.sourceFile !== relationConfig.targetFile) return false;
  if (parsed.sourceCollection !== relationConfig.targetCollection) return false;
  if (relationConfig.targetKey !== primaryKey) return false;
  return parsed.fieldPath === primaryKey;
}

function parseRelationKey(relationKey) {
  const parts = String(relationKey).split(":");
  if (parts.length < 3) return null;
  const [sourceFile, sourceCollection, ...fieldPathParts] = parts;
  const fieldPath = fieldPathParts.join(":").trim();
  if (!sourceFile || !sourceCollection || !fieldPath) return null;
  return { sourceFile, sourceCollection, fieldPath };
}

function normalizeNonEmptyString(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}
