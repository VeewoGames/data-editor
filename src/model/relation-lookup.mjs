import { getRows } from "../document-model.mjs";
import { buildRelationOptions } from "../relations.mjs";
import { buildRelationIndex } from "../validation.mjs";
import { listDocumentFieldsForCollection } from "./document-config.mjs";
import { getPrimaryKeyField } from "./field-role.mjs";

// Compile once per collection/configuration. Editing a reference to another
// table changes the selected value, not the other table's candidate list.
export function buildLookupInvalidation(file, collection, config, model) {
  const policy = model?.draftPolicies?.[collection];
  const fields = new Set([getPrimaryKeyField(config, file, collection), policy?.key, policy?.flag]);
  if (collection === "$" && model?.rootKeyField) fields.add(model.rootKeyField);
  for (const {fieldPath} of listDocumentFieldsForCollection(config, file, collection)) {
    fields.add(fieldPath[0]);
  }
  const prefix = file + ":" + collection + ":";
  let self = false;
  for (const [source, target] of Object.entries(config.relations ?? {})) {
    if (target.targetFile !== file || target.targetCollection !== collection) continue;
    fields.add(target.targetKey);
    if (!source.startsWith(prefix)) continue;
    self = true;
    fields.add(source.slice(prefix.length).split(".")[0]);
    for (const title of target.titleFields ?? []) fields.add(title);
  }
  // Same-collection backlinks use name, *_name, title or the first field.
  return (field, row) => {
    if (!field || fields.has(field)) return true;
    return self && (field === "name" || field === "title" || field.endsWith("_name")
      || !row || Object.keys(row)[0] === field);
  };
}

/**
 * @param {{
 *   relations: Record<string, import("./viewConfig").RelationConfig>;
 *   activeFilePath?: string | null;
 *   activeModel?: import("./documentModel").DocumentModel | null;
 *   sourceFilePath?: string | null;
 *   sourceCollectionPath?: string | null;
 *   loadDocument: (path: string) => Promise<import("./documentModel").DocumentModel>;
 * }} input
 * @returns {Promise<{
 *   errors: Array<{key:string;message:string}>;
 *   relationIndexes: Record<string, Set<string> | null>;
 *   relationOptions: Record<string, import("./relations").RelationOption[]>;
 * }>}
 */
export async function buildRelationLookupState({
  relations,
  activeFilePath = null,
  activeModel = null,
  sourceFilePath = null,
  sourceCollectionPath = null,
  loadDocument,
}) {
  const relationIndexes = {};
  const relationOptions = {};
  const documents=new Map(),errors=[];
  for (const [relationKey, target] of Object.entries(filterRelationsForSource(relations, sourceFilePath, sourceCollectionPath))) {
    try {
      const reference = activeFilePath && activeModel && target.targetFile === activeFilePath
        ? activeModel
        : await (documents.has(target.targetFile)?documents.get(target.targetFile):(documents.set(target.targetFile,loadDocument(target.targetFile)),documents.get(target.targetFile))); 
      const source = getRows(reference, target.targetCollection) ?? [];
      const policy = reference.draftPolicies?.[target.targetCollection];
      const referenceRows = policy ? source.filter(row => row[policy.flag] === false || !Object.hasOwn(row,policy.flag)) : source;
      relationIndexes[relationKey] = buildRelationIndex(referenceRows, target.targetKey);
      relationOptions[relationKey] = buildRelationOptions(referenceRows, target.targetKey, target.titleFields);
      relationIndexes[target.targetKey] ??= relationIndexes[relationKey];
      relationOptions[target.targetKey] ??= relationOptions[relationKey];
    } catch (error) {
      relationIndexes[relationKey] = null;
      errors.push({key:relationKey,message:error.message});
    }
  }
  return {
    relationIndexes,
    relationOptions,
    errors,
  };
}

function filterRelationsForSource(relations, sourceFilePath, sourceCollectionPath) {
  if (!sourceFilePath || !sourceCollectionPath) return relations ?? {};
  const prefix = `${sourceFilePath}:${sourceCollectionPath}:`;
  return Object.fromEntries(
    Object.entries(relations ?? {}).filter(([relationKey]) => relationKey.startsWith(prefix)),
  );
}
export const relationLookupScope=(projectId,file,collection,relations)=>JSON.stringify([projectId,file,collection,relations]);
const emptyRelationOptions=Object.freeze({});
const stableEmptyOptions=value=>value&&Object.getPrototypeOf(value)===Object.prototype&&Reflect.ownKeys(value).length===0?emptyRelationOptions:value;
export const relationLookupForScope=(scope,state)=>state.scope===scope?{indexes:state.indexes,options:stableEmptyOptions(state.options)}:{indexes:{},options:emptyRelationOptions};
