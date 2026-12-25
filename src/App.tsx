import { createFingerprintReader, prepareSavedRoot, yieldToBrowser } from './model/document-open.mjs';
import { reuseEquivalentRelationIndexes } from './validation/stable-inputs.mjs';
import { invalidateProjectReads, isReadInterruption, readJson } from './api/read-coordinator.mjs';
import { projectTemplateSearchRow, isTemplateProtectedField } from './detail/inline-template-text.mjs';
import { useInlineTemplateDefinitions, type InlineTemplateDefinition } from './detail/useInlineTemplateDefinitions';
import { ReferenceChanges, type ReferenceEdit } from './editing/reference-changes';
import { referenceDirectory, reconsiderReferences } from './detail/inline-references.mjs';
import { refreshCommandDocument } from "./editing/command-result-refresh.mjs";
import { useGeneratedFields } from "./view/useGeneratedFields";
import { presentEntryActionResult } from "./entry-action-result-presentation.mjs";
import { Profiler, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import * as Select from "@radix-ui/react-select";
import {
  checkEditorHealth,
  checkRecoveryBridgeHealth,
  createProject,
  deleteProject,
  reorderProjects,
  type ProjectRegistry,
  listFiles,
  listProjects,
  loadAutomationBindings,
  loadAutomationProfile,
  patchAutomationProfileRule,
  loadAutomationSkillCatalog,
  loadNestedSchemaCapabilities,
  listViewProfiles,
  loadDocument,
  loadDocumentMetadata,
  loadDocumentContent,
  loadDocumentIndex,
  loadViewConfig,
  loadSharedViews,
  loadViewProfile,
  recoverableRequestEventName,
  reopenEditor,
  rebuildFrontend,
  loadEntryActionResult,
  loadLatestEntryActionResult,
  loadEntryActionOutput,
  runEntryAction,
  ackStartEntryAction,
  saveDocument,
  saveDocuments,
  saveAutomationSettings as saveAutomationSettingsRequest,
  saveSharedViews,
  shutdownServer,
  saveViewConfig,
  saveViewProfile,
  updateProject,
  type DataFile,
  type DeviceEntryActionBindings,
  type EntryActionRunResult,
  type EntryActionBinding,
  type EntryActionRule,
  type EntryActionTarget,
  type ProjectDefinition,
  type SaveDocumentsResult,
  type CollectionView,
  type AutomationSkillCatalog,
  type AutomationSkillCatalogItem,
  type DocumentContentResponse,
  type DocumentIndexResponse,
  type FilterGroup,
  type FilterGroupNode,
  type FilterNode,
  type SharedViewIconId,
  type SharedViewGroupItem,
  type SharedViewLeafItem,
  type SharedViewsConfig,
  type SortRule,
  type SidebarTreePreferences,
  type UserViewLayoutState,
  type UserAutomationProfile,
  type UserViewProfile,
  type ViewConfig,
} from "./api/client";
import { Sidebar } from "./components/Sidebar";
import { ProjectManagerDialog } from "./components/ProjectManagerDialog";
import { SharedViewIconPicker } from "./components/SharedViewIconPicker";
import { Toolbar, type ToolbarSnapshot } from "./components/Toolbar";
import { ViewTabs, type ViewTabsSnapshot, type ViewTabReorderOperation } from "./components/ViewTabs";
import { ViewFilterBar, type ViewFilterBarSnapshot } from "./components/ViewFilterBar";
import type { CreateFilterOptionInput } from "./components/filters/MultiSelectFilterPopover";
import type { ActiveTextEditorHandle, ActiveTextEditorRegistrar } from "./editing";
import { RelationConfigDialog } from "./components/RelationConfigDialog";
import { SearchablePicker } from "./components/SearchablePicker";
import { DocumentFieldConfigDialog } from "./components/DocumentFieldConfigDialog";
import { FieldPresentationDialog } from "./components/FieldPresentationDialog";
import { PrimaryKeyCandidateBanner } from "./components/PrimaryKeyCandidateBanner";
import { collectProtectedIconPackIdsFromIcons, icons, isSharedViewIconPackLoaded, loadSharedViewIconPack, readSharedViewIconComponent, sharedViewDefaultIconId, sharedViewFallbackIcon } from "./components/icons";
import type { OptionFieldDraftCommit } from "./table/OptionFieldEditor";
import { DataTable, type FieldConfig, type TableFieldConfig, type TableSnapshot } from "./table/DataTable";
import { DetailPanel, type DetailEntryActionStatus, type DetailSnapshot } from "./detail/DetailPanel";
import { createNestedSchemaCapabilityResolver } from "./detail/nested-schema-capability.mjs";
import { EntryActionResultWaitCancelledError, waitForEntryActionResult as waitForEntryActionResultWithBackground, type WaitForEntryActionResultOutcome } from "./entry-action-result-wait";
import { shouldPreserveEntryActionFeedback, type EntryActionFeedbackSelection } from "./entry-action-feedback-context";
import { rowDigestBrowser } from "./row-digest-browser.mjs";
import { resolveEntryActionTargetSnapshot } from "./entry-action-target-snapshot.mjs";
import { defaultAutomationRuntime } from "./automation-runtime.mjs";
import { readSidebarCollapsed, writeSidebarCollapsed } from "./shell-preferences.mjs";
import {
  automationRuleSelectionAfterRemoval,
  normalizeAutomationRuleSelection,
  normalizeVisibleAutomationRuleSelection,
} from "./automation-rule-selection.mjs";
import {
  pruneOrphanAutomationRuleBindings,
  remapAutomationRuleBindingKey,
  removeAutomationRuleBinding,
} from "./automation-rule-draft.mjs";
import { buildDetailSelectionState, resolveDetailSelectionSync } from "./detail/selection-state.mjs";
import { stabilizeViewResult } from "./view/stable-view-result.mjs";
import { buildStableViewEngineRows } from "./view/stable-view-engine-rows.mjs";
import type { DataRecord, DocumentModel } from "./model/documentModel";
import { addField, addRow, buildDocumentModel, deleteField, deleteRow, getCollectionFields, getMainColumns, getNestedFields, getRows, setCellValue, rememberDraftInsertion } from "./model/documentModel";
import type { FieldDisplayType } from "./model/fieldTypes";
import { defaultTypeFor, isCompatible, resolveCompatibleDisplayType } from "./model/fieldTypes";
import type { RelationOption } from "./model/relations";
import { buildLookupInvalidation, buildRelationLookupState, relationLookupScope, relationLookupForScope } from "./model/relation-lookup.mjs";
import { getBacklinkColumnsForView } from "./model/backlink-grid.mjs";
import { buildBacklinkLookupState } from "./model/backlink-lookup.mjs";
import { buildMaintenanceLookupState } from "./model/maintenance-lookup.mjs";
import { resolveRelationTargetSelection } from "./model/relation-target-lookup.mjs";
import {
  buildPrimaryKeySyncSaveSnapshot,
  describePrimaryKeySyncBlockingIssues,
  describePrimaryKeySyncSaveResult,
} from "./model/primary-key-sync-save.mjs";
import type { PrimaryKeySyncSaveSnapshot } from "./model/primary-key-sync-save";
import { buildRelationKey } from "./model/relationPath";
import { parseRelationKey, type PrimaryKeyImpact, type PrimaryKeySyncPlan, type RelationBacklink } from "./model/relationMaintenance";
import { deriveBacklinkConfigs, syncBacklinksWithRelations } from "./model/fieldRole";
import { resolveAutoSuffixedPrimaryKeyValue } from "./model/primary-key-auto-suffix.mjs";
import { duplicateRowByRowId, reorderRowsByRowId } from "./model/writeback-adapter";
import { resolveCanReorderRows } from "./table/row-reorder-policy.mjs";
import { analyzePrimaryKeyCandidates, buildCollectionKey, type FilteredPrimaryKeyCandidate, type PrimaryKeyCandidate, type PrimaryKeyCandidateAnalysis } from "./model/primaryKeyCandidate";
import { findTitleField, getRecordTitle } from "./model/titleField";
import type { ValidationIssue } from "./model/validation";
import type { BacklinkGridColumn } from "./model/backlinkGrid";
import type { BacklinkConfig, FieldViewConfig, MultiSelectOptionColor, MultiSelectOptionView, RealFieldType, RelationConfig } from "./model/viewConfig";
import { currentRelationsVersion } from "./relation-defaults.mjs";
import { normalizeFileOrder } from "./file-order.mjs";
import { recordWindowAutosaveDebugEvent } from "./autosave-debug.mjs";
import {
  buildSelectedDocumentFields,
  findPreferredActiveDocumentField,
  shouldOpenDetailDocumentPanel,
} from "./model/document-field-state.mjs";
import { buildDocumentFieldKey, parseDocumentFieldKey } from "./model/document-config.mjs";
import {
  buildOptionConfigFromOptions,
  removeMultiSelectOptionFromRows,
  removeSingleSelectOptionFromRows,
  renameMultiSelectOptionInRows,
  renameSingleSelectOptionInRows,
} from "./multiselect-config.mjs";
import {
  buildViewContextKey,
  buildScrollContextKey,
  readPageContextState,
  readProjectPageContext,
  updatePageContextQuery,
  updatePageContextViewGrouping,
  writePageContextState,
  createPageContextScrollWriter,
  updatePageContextSelection,
  type ProjectPageContextState,
} from "./page-context-storage";
import {
  clearSharedViewUrlLocation,
  readSharedViewUrlLocation,
  writeProjectUrlLocation,
  writeSharedViewUrlLocation,
} from "./shared-view-location.mjs";
import {
  applyLocalPathMigrations,
  applyPageContextPathMigrations,
  applyProfilePathMigrations,
  applyViewConfigPathMigrations,
  detectPathMigrations,
  fingerprintProjectScope,
  selectFingerprintMigrationBaseline,
  migrateFingerprintCache,
  readFingerprintCache,
  rewriteSharedViewsConfig,
  writeFingerprintCache,
} from "./path-migration.mjs";
import {
  copyViewLayoutState,
  emptyLocalViewState,
  deleteLocalViewState,
  mutateProfileViewLayoutState,
  readLocalFileOrder,
  readViewLayoutState,
  readLocalSharedViewDrafts,
  readLocalViewState,
  writeLocalFileOrder,
  writeLocalSharedViewDrafts,
  resetViewLayoutState,
  writeLocalViewState,
} from "./view-state-storage.mjs";
import {
  cloneUiPreferences,
  defaultUiPreferences,
  normalizeUiPreferences,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type UiPreferences,
  type UiTheme,
} from "./ui-preferences";
import { createDefaultFilterRule, withRules } from "./view/filter-rules.mjs";
import { deriveNewRowSeedValues } from "./view/new-row-seeding.mjs";
import { updateHeaderSorts } from "./view/sorting.mjs";
import { runView } from "./view/view-engine.mjs";
import {
  discoverProjectedFields,
  isDerivedField,
  projectDerivedFields,
} from "./view/derived-field-projection.mjs";
import type { ViewEngineRow, ViewInput, ViewResult } from "./view/contracts";
import { applyValidationIssueOverrides, buildIssueKey, buildValidationSnapshot, patchValidationSnapshotForField, patchValidationSnapshotForRowField } from "./validation/issue-map.mjs";
import type { ValidationFieldConfig as ValidationFieldConfigType, ValidationRuleConfig as ValidationRuleConfigType, ValidationSnapshot as ValidationSnapshotType } from "./validation/issue-map";
import { createSaveCoordinator, type AutosaveDomain, type AutosaveState } from "./save-coordinator";
import { buildDocumentStore, type CollectionStore, type DocumentStore, type TableRowView } from "./model/document-store";
import { addFieldByRowId, deleteRowByRowId, setCellValueByRowId } from "./model/writeback-adapter";
import { describeFileBasename, matchesFileSearchQuery } from "./searchable-picker-utils.mjs";
import { applySidebarTreePreferences, buildSidebarTree, buildSidebarTreePreferences, findSidebarFallbackFilePath } from "./sidebar-tree.mjs";
import {
  collectionConfigKey,
  createSharedViewConfig,
  deleteSharedViewConfig,
  hasViewDraft,
  mergeSharedViewWithDraft,
  renameSharedViewConfig,
  resetActiveSharedViewDraft,
  saveSharedViewDraftsToConfig,
  updateSharedViewConfig,
  updateSharedViewIconConfig,
} from "./view/view-state.mjs";
import {
  applyStructureDraftToConfig,
  createViewGroupConfig,
  createViewInGroupConfig,
  draftSharedViewStructure,
  duplicateViewGroupConfig,
  deleteViewGroupConfig,
  renameViewGroupConfig,
  resolveSharedViewStructure,
} from "./view/shared-view-structure.mjs";

type ServiceLifecycleState = "running" | "closed" | "recovering" | "disconnected" | "recoveredPendingReload" | "bridgeUnavailable";
type SharedViewDraftState = Pick<UserViewProfile, "lastActiveViews" | "viewDrafts" | "viewOrderDrafts" | "structureDrafts">;
type SharedViewUrlLocationState = {
  projectId: string | null;
  path: string | null;
  collectionPath: string | null;
  viewId: string | null;
};
type SharedViewUrlResolutionResult = {
  invalidProjectId: boolean;
  invalidPath: boolean;
  invalidCollectionPath: boolean;
  invalidViewId: boolean;
};
type ResolvedCollectionViewsState = {
  topLevelItems: Array<
    | SharedViewLeafItem
    | SharedViewGroupItem
  >;
  flattenedViews: CollectionView[];
  activeView: CollectionView | null;
  activeViewId: string | null;
  activeGroupId: string | null;
  expandedGroupId: string | null;
  viewsById: Record<string, CollectionView>;
  parentGroupIdByViewId: Record<string, string | null>;
  lastActiveViewIdByGroupId: Record<string, string>;
};

function collectProtectedSharedViewIconPackIds(topLevelItems: Array<SharedViewLeafItem | SharedViewGroupItem>) {
  return collectProtectedIconPackIdsFromIcons(
    topLevelItems.flatMap((item) => (
      item.kind === "view"
        ? [item.icon].filter((icon): icon is SharedViewIconId => !!icon)
        : [
          item.icon,
          ...item.views.map((viewItem) => viewItem.icon),
        ].filter((icon): icon is SharedViewIconId => !!icon)
    )),
  );
}
type SidebarTreeNodeLike = {
  id: string;
  kind: string;
  file?: DataFile;
  filePath?: string;
  children?: SidebarTreeNodeLike[];
};
type DeferredTaskHandle = { kind: "idle"; id: number } | { kind: "timeout"; id: number } | null;
const defaultRecoveryBridgePort = 8791;
const detailReorderReactProfilingStorageKey = "data-editor:enable-detail-reorder-profiling";
const entryActionDismissedRunStorageKeyPrefix = "data-editor:entry-action-dismissed-run";
const emptyFilterGroup: FilterGroup = { topLevelRules: [], advancedRoot: null };
const emptySortRules: SortRule[] = [];
const buildDocumentStoreTyped = buildDocumentStore as (input: {
  documentId: string;
  model: DocumentModel;
  previousStore?: DocumentStore | null;
  collectionIdentityOverrides?: Map<string, string[]> | null;
}) => DocumentStore;
const resolveCanReorderRowsTyped = resolveCanReorderRows as unknown as (input: {
  model: DocumentModel | null;
  collectionPath: string;
  query: string;
  filters: FilterGroup;
  sorts: SortRule[];
  commandSaving: boolean;
  closing: boolean;
  rebuilding: boolean;
  restarting: boolean;
}) => boolean;
const duplicateRowByRowIdTyped = duplicateRowByRowId as (input: {
  documentId?: string;
  model: DocumentModel;
  store: DocumentStore;
  collectionPath: string;
  rowId: string;
  primaryKeyField?: string | null;
}) => { rowId: string; sourceIndex: number; sourceKey: string | null };
const runViewTyped = runView as (input: ViewInput) => ViewResult;
const sidebarTreePrefsStorageKey = "data-editor:__sidebar-tree-prefs";
type AutomationModelOption = { value: string; label: string };
type DeviceEntryActionBindingStatus = NonNullable<DeviceEntryActionBindings["bindingStatuses"]>[string];
type EntryActionDismissalIdentity = {
  actionId: string;
  projectId: string;
  sourcePath: string;
  collectionPath: string;
  rowId: string | null;
  sourceRowIndex: number | null;
};
const automationRuntimeInheritValue = "__inherit__";
const automationModelOptions: AutomationModelOption[] = [
  { value: "gpt-5.5", label: "5.5" },
  { value: "gpt-5.6-sol", label: "5.6 Sol" },
  { value: "gpt-5.6-terra", label: "5.6 Terra" },
  { value: "gpt-5.6-luna", label: "5.6 Luna" },
  { value: "gpt-5.4", label: "5.4" },
  { value: "gpt-5.4-mini", label: "5.4 Mini" },
  { value: "gpt-5.3-codex-spark", label: "5.3 Codex Spark" },
];

function entryActionDismissalStorageKey(identity: EntryActionDismissalIdentity) {
  const rowIdentity = identity.rowId ? `id:${identity.rowId}` : `index:${identity.sourceRowIndex ?? ""}`;
  return `${entryActionDismissedRunStorageKeyPrefix}:${encodeURIComponent([
    identity.projectId,
    identity.actionId,
    identity.sourcePath,
    identity.collectionPath,
    rowIdentity,
  ].join("|"))}`;
}

function isEntryActionRunDismissed(identity: EntryActionDismissalIdentity, runId: string) {
  try {
    return window.localStorage.getItem(entryActionDismissalStorageKey(identity)) === runId;
  } catch {
    return false;
  }
}

function dismissEntryActionRun(identity: EntryActionDismissalIdentity, runId: string) {
  try {
    window.localStorage.setItem(entryActionDismissalStorageKey(identity), runId);
  } catch {
    // Dismissal remains local to the current page when storage is unavailable.
  }
}

function markPerf(name: string) {
  if (typeof performance === "undefined" || typeof performance.mark !== "function") return;
  performance.mark(name);
}

function measurePerf(name: string, start: string, end: string) {
  if (typeof performance === "undefined" || typeof performance.measure !== "function") return;
  try {
    performance.measure(name, start, end);
  } catch {
    // Ignore missing marks during ad-hoc profiling.
  }
}

function recordPerfDuration(name: string, duration: number) {
  if (typeof performance === "undefined" || typeof performance.measure !== "function") return;
  try {
    performance.measure(name, {
      start: Math.max(0, performance.now() - duration),
      duration,
    });
  } catch {
    // Ignore unsupported measure options during ad-hoc profiling.
  }
}

function scheduleDeferredTask(handleRef: { current: DeferredTaskHandle }, task: () => void, timeoutMs = 120) {
  cancelDeferredTask(handleRef.current);
  let handle: DeferredTaskHandle;
  const run = () => {
    if (handleRef.current !== handle) return;
    handleRef.current = null;
    task();
  };
  if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
    handle = { kind: "idle", id: window.requestIdleCallback(run, { timeout: timeoutMs }) };
  } else {
    handle = { kind: "timeout", id: window.setTimeout(run, timeoutMs) };
  }
  handleRef.current = handle;
}

function cancelDeferredTask(handle: DeferredTaskHandle) {
  if (!handle || typeof window === "undefined") return;
  if (handle.kind === "idle" && typeof window.cancelIdleCallback === "function") {
    window.cancelIdleCallback(handle.id);
    return;
  }
  if (handle.kind === "timeout") {
    window.clearTimeout(handle.id);
  }
}

function readRawLocalSidebarTreePreferences(localStorage: Storage) {
  const rawValue = localStorage.getItem(sidebarTreePrefsStorageKey);
  if (!rawValue) return undefined;
  try {
    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function writeStoredLocalSidebarTreePreferences(localStorage: Storage, value: unknown) {
  const normalized = cloneSidebarTreePreferences(value);
  const explicitExpandedNodeIds = hasExplicitExpandedNodeIds(value);
  if (Object.keys(normalized.childOrderByParent).length === 0 && !explicitExpandedNodeIds) {
    localStorage.removeItem(sidebarTreePrefsStorageKey);
    return;
  }
  localStorage.setItem(sidebarTreePrefsStorageKey, JSON.stringify(serializeSidebarTreeState(normalized, explicitExpandedNodeIds)));
}

type PathMigration = {
  oldPath: string;
  newPath: string;
  reason: "file-move" | "folder-move" | "rename";
  confidence: "high";
};

type PathRewriteContext = {
  collectionPathsByFile: Record<string, string[]>;
  viewIdsByCollectionKey: Record<string, string[]>;
};

function emptySharedViewUrlResolutionResult(): SharedViewUrlResolutionResult {
  return {
    invalidProjectId: false,
    invalidPath: false,
    invalidCollectionPath: false,
    invalidViewId: false,
  };
}

function addUniqueRecordValue(record: Record<string, string[]>, key: string, value: string) {
  if (!key || !value) return;
  record[key] ??= [];
  if (!record[key].includes(value)) record[key].push(value);
}

function addCollectionKeyToRewriteContext(context: PathRewriteContext, collectionKey: string | null | undefined, viewIds: string[] = []) {
  if (!collectionKey) return;
  const separatorIndex = collectionKey.indexOf(":");
  if (separatorIndex <= 0) return;
  const filePath = collectionKey.slice(0, separatorIndex);
  const collectionPath = collectionKey.slice(separatorIndex + 1);
  if (!filePath || !collectionPath) return;
  addUniqueRecordValue(context.collectionPathsByFile, filePath, collectionPath);
  for (const viewId of viewIds) addUniqueRecordValue(context.viewIdsByCollectionKey, collectionKey, viewId);
}

function collectViewIdsFromSharedViews(sharedViewsConfig: SharedViewsConfig, collectionKey: string) {
  const collection = sharedViewsConfig.collections?.[collectionKey];
  const viewIds: string[] = [];
  for (const item of collection?.items ?? []) {
    if (item.kind === "group") {
      for (const view of item.views) viewIds.push(view.view.id);
      continue;
    }
    viewIds.push(item.view.id);
  }
  return [
    "all",
    collection?.defaultViewId ?? "",
    ...viewIds,
  ].filter(Boolean);
}

function collectCollectionKeyMapContext(context: PathRewriteContext, keys: Iterable<string>, viewIdsByKey?: Record<string, string[]>) {
  for (const key of keys) addCollectionKeyToRewriteContext(context, key, viewIdsByKey?.[key] ?? []);
}

function collectLocalStorageViewIds(context: PathRewriteContext, localStorage: Storage) {
  for (const collectionKey of Object.keys(context.viewIdsByCollectionKey)) {
    const prefix = `data-editor:${collectionKey}:`;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      const encodedViewId = rest.split(":")[0];
      if (!encodedViewId) continue;
      try {
        addUniqueRecordValue(context.viewIdsByCollectionKey, collectionKey, decodeURIComponent(encodedViewId));
      } catch {
        addUniqueRecordValue(context.viewIdsByCollectionKey, collectionKey, encodedViewId);
      }
    }
  }
}

function isLocalViewStoragePayload(parts: string[]) {
  if (parts.length === 1) return parts[0] === "__order" || parts[0] === "__detail-order";
  return ["width", "hidden", "wrapped"].includes(parts.at(-1) ?? "");
}

function collectLocalOnlyViewLayoutContext(context: PathRewriteContext, migrations: PathMigration[], localStorage: Storage) {
  for (const migration of migrations) {
    const prefix = `data-editor:${migration.oldPath}:`;
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(prefix)) continue;
      const parts = key.slice(prefix.length).split(":");
      if (parts.at(-1) === "__detail-order" && parts.length >= 2) {
        const collectionPath = parts.slice(0, -1).join(":");
        if (collectionPath) addUniqueRecordValue(context.collectionPathsByFile, migration.oldPath, collectionPath);
      }
      for (let viewIdIndex = 1; viewIdIndex < parts.length; viewIdIndex += 1) {
        const payloadParts = parts.slice(viewIdIndex + 1);
        if (!isLocalViewStoragePayload(payloadParts)) continue;
        const collectionPath = parts.slice(0, viewIdIndex).join(":");
        const encodedViewId = parts[viewIdIndex];
        if (!collectionPath || !encodedViewId) continue;
        const collectionKey = `${migration.oldPath}:${collectionPath}`;
        addCollectionKeyToRewriteContext(context, collectionKey);
        try {
          addUniqueRecordValue(context.viewIdsByCollectionKey, collectionKey, decodeURIComponent(encodedViewId));
        } catch {
          addUniqueRecordValue(context.viewIdsByCollectionKey, collectionKey, encodedViewId);
        }
      }
    }
  }
}

function buildPathRewriteContext(input: {
  migrations: PathMigration[];
  viewConfig: ViewConfig;
  sharedViewsConfig: SharedViewsConfig;
  profile: UserViewProfile | null;
  localSharedViewDrafts: SharedViewDraftState;
  pageContext: ReturnType<typeof readProjectPageContext>;
  localStorage: Storage;
}) {
  const context: PathRewriteContext = { collectionPathsByFile: {}, viewIdsByCollectionKey: {} };
  for (const migration of input.migrations) {
    context.collectionPathsByFile[migration.oldPath] = [];
    context.viewIdsByCollectionKey[`${migration.oldPath}:$`] = ["all"];
  }

  for (const collectionKey of Object.keys(input.sharedViewsConfig.collections ?? {})) {
    addCollectionKeyToRewriteContext(context, collectionKey, collectViewIdsFromSharedViews(input.sharedViewsConfig, collectionKey));
  }
  collectCollectionKeyMapContext(context, Object.keys(input.viewConfig.primaryKeys ?? {}));
  collectCollectionKeyMapContext(context, Object.keys(input.profile?.lastActiveViews ?? {}), input.profile?.lastActiveViews ? Object.fromEntries(Object.entries(input.profile.lastActiveViews).map(([key, viewId]) => [key, [viewId]])) : undefined);
  collectCollectionKeyMapContext(context, Object.keys(input.profile?.viewDrafts ?? {}), Object.fromEntries(Object.entries(input.profile?.viewDrafts ?? {}).map(([key, views]) => [key, Object.keys(views ?? {})])));
  collectCollectionKeyMapContext(context, Object.keys(input.profile?.viewOrderDrafts ?? {}), input.profile?.viewOrderDrafts);
  collectCollectionKeyMapContext(context, Object.keys(input.profile?.viewLayouts ?? {}), Object.fromEntries(Object.entries(input.profile?.viewLayouts ?? {}).map(([key, views]) => [key, Object.keys(views ?? {})])));
  collectCollectionKeyMapContext(context, Object.keys(input.profile?.collections ?? {}));
  collectCollectionKeyMapContext(context, Object.keys(input.localSharedViewDrafts.lastActiveViews ?? {}), Object.fromEntries(Object.entries(input.localSharedViewDrafts.lastActiveViews ?? {}).map(([key, viewId]) => [key, [viewId]])));
  collectCollectionKeyMapContext(context, Object.keys(input.localSharedViewDrafts.viewDrafts ?? {}), Object.fromEntries(Object.entries(input.localSharedViewDrafts.viewDrafts ?? {}).map(([key, views]) => [key, Object.keys(views ?? {})])));
  collectCollectionKeyMapContext(context, Object.keys(input.localSharedViewDrafts.viewOrderDrafts ?? {}), input.localSharedViewDrafts.viewOrderDrafts);

  if (input.pageContext.selectedPath && input.pageContext.collectionPath) {
    addCollectionKeyToRewriteContext(context, `${input.pageContext.selectedPath}:${input.pageContext.collectionPath}`);
  }
  collectLocalOnlyViewLayoutContext(context, input.migrations, input.localStorage);
  collectLocalStorageViewIds(context, input.localStorage);
  return context;
}


type PendingNestedOpenTarget = {
  rowId: string | null;
  sourceRowIndex: number | null;
  fieldName: string;
  requestKey: number;
};

export function App() {
  const [files, setFiles] = useState<DataFile[]>([]);
  const [projects, setProjects] = useState<ProjectDefinition[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [historyNavigation, setHistoryNavigation] = useState(0);
  const [projectSettingsOpen, setProjectSettingsOpen] = useState(false);
  const [projectManagerOpen, setProjectManagerOpen] = useState(false);
  const [projectManagementBusy, setProjectManagementBusy] = useState(false);
  const [projectManagementError, setProjectManagementError] = useState<string | null>(null);
  const [projectRegistryUncertain, setProjectRegistryUncertain] = useState(false);
  const projectManagementBusyRef = useRef(false);
  const missingCurrentProjectRef = useRef(false);
  const [automationSettingsOpen, setAutomationSettingsOpen] = useState(false);
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [model, setModel] = useState<DocumentModel | null>(null);
  const [nestedSchemaResolver, setNestedSchemaResolver] = useState(() => createNestedSchemaCapabilityResolver());
  const [collectionPath, setCollectionPath] = useState("$");
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [selectedRowIdState, setSelectedRowIdState] = useState<string | null>(null);
  const [dataDirty, setDataDirty] = useState(false);
  const [viewConfigDirty, setViewConfigDirty] = useState(false);
  const [profileDirty, setProfileDirty] = useState(false);
  const [viewDraftDirty, setViewDraftDirty] = useState(false);
  const [toolbarQueryOverride, setToolbarQueryOverride] = useState<string | null>(null);
  const [commandSaving, setCommandSaving] = useState(false);
  const [entryActionRunningId, setEntryActionRunningId] = useState<string | null>(null);
  const [entryActionErrorMessage, setEntryActionErrorMessage] = useState<string | null>(null);
  const [entryActionStatus, setEntryActionStatus] = useState<DetailEntryActionStatus | null>(null);
  const entryActionWatchIdRef = useRef(0);
  const [automationProfileState, setAutomationProfileState] = useState<UserAutomationProfile>({ rules: [] });
  const [automationBindingsState, setAutomationBindingsState] = useState<DeviceEntryActionBindings>({ defaults: {}, bindings: {} });
  const [autosaveState, setAutosaveState] = useState<AutosaveState>("idle");
  const [closing, setClosing] = useState(false);
  const [rebuilding, setRebuilding] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [serviceLifecycleState, setServiceLifecycleState] = useState<ServiceLifecycleState>("running");
  const [disconnectMessage, setDisconnectMessage] = useState("");
  const [flashStatus, setFlashStatus] = useState(() => consumeTransientStatus());
  const [status, setStatus] = useState("");
  const [inlineTemplateSource,setInlineTemplateSource]=useState<{projectId:string|null;templates:any[]}|null>(null);
  const [dependencyLoadState,setDependencyLoadState] = useState<Record<string,string>>({});
  const relationReadAbortRef=useRef<AbortController|null>(null);
  const backlinkReadAbortRef=useRef<AbortController|null>(null);
  const [loadedRelationIndexes, setRelationIndexes] = useState<Record<string, Set<string> | null>>({});
  const [dataRevision, bumpDataRevision] = useState(0);
  const [loadedRelationOptions, setRelationOptions] = useState<Record<string, RelationOption[]>>({});
  const [relationBacklinks, setRelationBacklinks] = useState<RelationBacklink[]>([]);
  const [backlinkColumns, setBacklinkColumns] = useState<BacklinkGridColumn[]>([]);
  const [backlinkValuesByRowIdState, setBacklinkValuesByRowIdState] = useState<Record<string, Record<string, RelationBacklink[]>>>({});
  const [primaryKeyImpacts, setPrimaryKeyImpacts] = useState<Record<string, PrimaryKeyImpact>>({});
  const [primaryKeySyncPlan, setPrimaryKeySyncPlan] = useState<PrimaryKeySyncPlan | null>(null);
  const [primaryKeySyncDialogOpen, setPrimaryKeySyncDialogOpen] = useState(false);
  const [primaryKeySyncResult, setPrimaryKeySyncResult] = useState<SaveDocumentsResult | null>(null);
  const [documentIndex, setDocumentIndex] = useState<DocumentIndexResponse>({ docRoot: null, entries: {} });
  const [documentIndexError, setDocumentIndexError] = useState<string | null>(null);
  const [activeDocumentFieldName, setActiveDocumentFieldName] = useState<string | null>(null);
  const [documentContent, setDocumentContent] = useState<DocumentContentResponse | null>(null);
  const [documentContentLoading, setDocumentContentLoading] = useState(false);
  const [documentContentError, setDocumentContentError] = useState<string | null>(null);
  const [addFieldOpen, setAddFieldOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState("");
  const [newFieldType, setNewFieldType] = useState<FieldDisplayType>("Text");
  const [newFieldApplyAll, setNewFieldApplyAll] = useState(false);
  const [pendingDeleteRow, setPendingDeleteRow] = useState<number | null>(null);
  const [pendingDeleteRowId, setPendingDeleteRowId] = useState<string | null>(null);
  const [pendingDeleteField, setPendingDeleteField] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [pendingNestedOpen, setPendingNestedOpen] = useState<PendingNestedOpenTarget | null>(null);
  const [filterBarVisible, setFilterBarVisible] = useState(true);
  const [tableTextEditMode, setTableTextEditMode] = useState(false);
  const enableTableTextEditMode = useCallback(() => {
    setTableTextEditMode((current) => current ? current : true);
  }, []);
  const [pendingOpenFilterRuleId, setPendingOpenFilterRuleId] = useState<string | null>(null);
  const handleAutoOpenFilterRuleHandled = useCallback(() => {
    setPendingOpenFilterRuleId(null);
  }, []);
  const [uiRevision, bumpUiRevision] = useState(0);
  const [layoutRevision, bumpLayoutRevision] = useState(0);
  const [tableRevision, bumpTableRevision] = useState(0);
  const [, setSharedViewIconPackVersion] = useState(0);
  const [viewConfig, setViewConfig] = useState<ViewConfig>(emptyProjectViewConfig());
  const [loadedRelationScope,setLoadedRelationScope]=useState<string|null>(null);
  const relationScope=relationLookupScope(activeProjectId,selectedPath,collectionPath,viewConfig.relations);
  const {indexes:scopedRelationIndexes,options:relationOptions}=useMemo<{indexes:Record<string,Set<string>|null>;options:Record<string,RelationOption[]>}>(()=>relationLookupForScope(relationScope,{scope:loadedRelationScope,indexes:loadedRelationIndexes,options:loadedRelationOptions}),[relationScope,loadedRelationScope,loadedRelationIndexes,loadedRelationOptions]);
  const stableRelationIndexesRef = useRef<Record<string, Set<string> | null>>({});
  const relationIndexes = useMemo(() => {
    const next = reuseEquivalentRelationIndexes(stableRelationIndexesRef.current, scopedRelationIndexes);
    stableRelationIndexesRef.current = next;
    return next;
  }, [scopedRelationIndexes]);
  const [sharedViewsConfig, setSharedViewsConfig] = useState<SharedViewsConfig>(emptySharedViewsConfig());
  const [localSharedViewDrafts, setLocalSharedViewDrafts] = useState<SharedViewDraftState>(() => readLocalSharedViewDrafts(window.localStorage));
  const [viewProfiles, setViewProfiles] = useState<string[]>([]);
  const [selectedViewProfileName, setSelectedViewProfileName] = useState<string | null>(() => localStorage.getItem(selectedViewProfileStorageKey));
  const [selectedViewProfile, setSelectedViewProfile] = useState<UserViewProfile>(emptyUserViewProfile());
  const [uiPreferences, setUiPreferences] = useState<UiPreferences>(() => readLocalUiPreferences(window.localStorage));
  const [scrollRestoreKey, setScrollRestoreKey] = useState<string | null>(null);
  const [initialScrollPosition, setInitialScrollPosition] = useState<{ scrollTop: number; scrollLeft: number } | null>(null);
  const [bridgePort, setBridgePort] = useState(defaultRecoveryBridgePort);
  const [sharedViewDirectSavePending, setSharedViewDirectSavePending] = useState(false);
  const [newProfileOpen, setNewProfileOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [relationConfigField, setRelationConfigField] = useState<string | null>(null);
  const [documentConfigField, setDocumentConfigField] = useState<string | null>(null);
  const [fieldPresentationField, setFieldPresentationField] = useState<string | null>(null);
  const [dismissedCandidateKeys, setDismissedCandidateKeys] = useState<string[]>([]);
  const [primaryKeyCandidateDialogOpen, setPrimaryKeyCandidateDialogOpen] = useState(false);
  const [selectedPrimaryKeyCandidate, setSelectedPrimaryKeyCandidate] = useState<string>("");
  const openRequestRef = useRef(0);
  const documentReadAbortRef = useRef<AbortController | null>(null);
  const fingerprintWarmupAbortRef = useRef<AbortController | null>(null);
  const offerLookupRef = useRef<((model: DocumentModel) => void) | null>(null);
  const workspaceLoadRequestRef = useRef(0);
  const maintenanceRequestRef = useRef(0);
  const filesRef = useRef<DataFile[]>([]);
  const activeProjectIdRef = useRef<string | null>(null);
  const modelRef = useRef<DocumentModel | null>(null);
  const savedDocumentRootRef = useRef<unknown | null>(null);
  const selectedPathRef = useRef<string | null>(null);
  const pendingSharedViewUrlLocationRef = useRef<SharedViewUrlLocationState | null>(
    typeof window === "undefined" ? null : readSharedViewUrlLocation(window.location),
  );
  const sharedViewUrlResolutionRef = useRef<SharedViewUrlResolutionResult>(emptySharedViewUrlResolutionResult());
  const collectionPathRef = useRef("$");
  const selectedRowIdRef = useRef<string | null>(null);
  const selectedSourceRowIndexRef = useRef<number | null>(null);
  const titleFieldRef = useRef<string | null>(null);
  const dataDirtyRef = useRef(false);
  const viewConfigRef = useRef<ViewConfig>(emptyProjectViewConfig());
  const sharedViewDirectSaveRetryRef = useRef<null | (() => Promise<void>)>(null);
  const viewConfigDirtyRef = useRef(false);
  const profileDirtyRef = useRef(false);
  const relationIndexRequestRef = useRef(0);
  const backlinkRequestRef = useRef(0);
  // Table rendering advances on every edit. Only lookup inputs invalidate
  // background reads and columns, including edits made in place.
  const [dependencyRevision, bumpDependencyRevision] = useState(0);
  const invalidatesLookups = useMemo(() => buildLookupInvalidation(selectedPath, collectionPath, viewConfig, model),
    [selectedPath, collectionPath, model, viewConfig.relations, viewConfig.primaryKeys, viewConfig.documentFields]);
  const dependencyLoadContext = useMemo(() => ({ projectId: activeProjectId, path: selectedPath }),
    [activeProjectId, selectedPath, collectionPath, model, dependencyRevision, viewConfig.relations, viewConfig.backlinks, viewConfig.primaryKeys]);
  const dependencyLoadContextRef = useRef(dependencyLoadContext);
  useLayoutEffect(() => {
    dependencyLoadContextRef.current = dependencyLoadContext;
    invalidateDependencyLoads();
    setRelationIndexes(current => reuseEquivalentRelationIndexes(current, {}));
    setRelationOptions({});
    setLoadedRelationScope(null);
    setBacklinkColumns([]);
    setBacklinkValuesByRowIdState({});
    setDependencyLoadState({});
  }, [dependencyLoadContext]);
  const relationWarmupHandleRef = useRef<DeferredTaskHandle>(null);
  const backlinkWarmupHandleRef = useRef<DeferredTaskHandle>(null);
  const deferRelationWarmupRef = useRef(false);
  const deferBacklinkWarmupRef = useRef(false);
  const selectedViewProfileNameRef = useRef<string | null>(null);
  const selectedViewProfileRef = useRef<UserViewProfile>(emptyUserViewProfile());
  const bridgePortRef = useRef(defaultRecoveryBridgePort);
  const sharedViewsConfigRef = useRef<SharedViewsConfig>(emptySharedViewsConfig());
  const sharedViewDirectSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const serviceLifecycleStateRef = useRef<ServiceLifecycleState>("running");
  const detailOpenRef = useRef(false);
  const documentStoreRef = useRef<DocumentStore | null>(null);
  const prebuiltDocumentStoreRef = useRef<{ documentId: string; model: DocumentModel; store: DocumentStore } | null>(null);
  const validationSnapshotRef = useRef<{
    snapshot: ValidationSnapshotType;
    fieldConfig: ValidationFieldConfigType | null;
    ruleConfig: ValidationRuleConfigType | null;
    relationIndexes: Record<string, Set<string> | null> | null;
    sourcePath: string | null;
    collectionPath: string | null;
  } | null>(null);
  const validationInvalidationRef = useRef<
    { type: "full" }
    | { type: "row-field"; rowId: string | null; rowIndex: number | null; fieldName: string }
    | { type: "field"; fieldName: string }
  >({ type: "full" });
  const autoRecoverAttemptedRef = useRef(false);
  const disconnectFlowPromiseRef = useRef<Promise<void> | null>(null);
  const healthFailureCountRef = useRef(0);
  const disconnectConfirmTimerRef = useRef<number | null>(null);
  const manualClosedRef = useRef(false);
  const [sidebarWidth, setSidebarWidth] = useState(() => readSidebarWidth());
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => readSidebarCollapsed(window.localStorage));
  const collapseSidebarButtonRef = useRef<HTMLButtonElement | null>(null);
  const expandSidebarButtonRef = useRef<HTMLButtonElement | null>(null);
  const pendingSidebarFocusRef = useRef<"collapse" | "expand" | null>(null);
  const [detailPanelWidth, setDetailPanelWidth] = useState(() => readDetailPanelWidth());
  const [detailDocumentPanelOpen, setDetailDocumentPanelOpen] = useState(() => readDetailDocumentPanelOpen());
  const [detailDocumentPanelWidth, setDetailDocumentPanelWidth] = useState(() => readDetailDocumentPanelWidth());
  const [validationIssueOverrides, setValidationIssueOverrides] = useState<Record<string, ValidationIssue | null>>({});
  const primaryKeySyncSnapshotRef = useRef<PrimaryKeySyncSaveSnapshot | null>(null);
  const primaryKeySyncPlanRef = useRef<PrimaryKeySyncPlan | null>(null);
  const autosaveStateRef = useRef<AutosaveState>("idle");
  const autosaveInFlightRef = useRef(false);
  const commandSavingRef = useRef(false);
  const activeTextEditorRef = useRef<ActiveTextEditorHandle | null>(null);
  const pendingReference = useRef<string | null>(null);
  const referenceChanges = useRef(new ReferenceChanges());
  const referenceTargets = useRef<Record<string,Record<string,string>>>({});
  const referenceTemplates = useRef<InlineTemplateDefinition[]>([]);
  const closingRef = useRef(false);
  const rebuildingRef = useRef(false);
  const restartingRef = useRef(false);
  const profileSavePromiseRef = useRef<Promise<void> | null>(null);
  const saveRevisionRef = useRef<Record<AutosaveDomain, number>>({ document: 0, "project-config": 0, profile: 0 });
  const saveScopeEpochRef = useRef(0);
  const loadedProjectIdRef = useRef<string | null>(null);
  const loadedFingerprintScopeRef=useRef<string|null>(null);
  const viewDraftDirtyRef = useRef(false);
  const activeProject = useMemo(
    () => projects.find((project) => project.id === activeProjectId) ?? null,
    [projects, activeProjectId],
  );
  const selectedDataFile = useMemo(
    () => files.find((file) => file.path === selectedPath) ?? null,
    [files, selectedPath],
  );
  const detailReorderPerfRef = useRef({
    generation: 0,
    active: false,
    awaitingRows: false,
    awaitingFieldConfig: false,
    awaitingViewRows: false,
    awaitingIssues: false,
    awaitingBacklinks: false,
    awaitingMaintenance: false,
    awaitingMainContentRender: false,
    awaitingTableRender: false,
    awaitingDetailPanelRender: false,
    awaitingViewTabsRender: false,
    awaitingFilterBarRender: false,
    awaitingPrimaryKeyBannerRender: false,
  });
  const toolbarDirty = dataDirty || viewConfigDirty || profileDirty;
  const globalDirty = toolbarDirty || viewDraftDirty;
  const statusText = status || flashStatus;
  const detailReorderReactProfilingEnabled = typeof window !== "undefined"
    && window.localStorage.getItem(detailReorderReactProfilingStorageKey) === "1";
  useEffect(() => {
    sharedViewsConfigRef.current = sharedViewsConfig;
  }, [sharedViewsConfig]);

  function commitSharedViewsConfig(nextConfig: SharedViewsConfig) {
    sharedViewsConfigRef.current = nextConfig;
    setSharedViewsConfig(nextConfig);
  }
  const saveCoordinator = useMemo(
    () => createSaveCoordinator({
      delayMs: 800,
      getSnapshot: () => ({
        dirtyDomains: collectAutosaveDirtyDomains(),
      }),
      flush: async (reason, snapshot) => flushAutosaveTargets(reason, snapshot.dirtyDomains),
      onStatusChange: (nextState, details) => {
        setAutosaveState(nextState);
        recordWindowAutosaveDebugEvent({
          kind: "state",
          state: nextState,
          dirtyDomains: details.dirtyDomains,
          errorMessage: details.errorMessage ?? undefined,
        });
      },
    }),
    [],
  );
  const registerActiveTextEditor = useCallback<ActiveTextEditorRegistrar>((handle, sourceHandle) => {
    if (!handle) {
      if (!sourceHandle || activeTextEditorRef.current === sourceHandle) {
        activeTextEditorRef.current = null;
      }
      return;
    }
    activeTextEditorRef.current = handle;
  }, []);
  const flushActiveTextEditorDraft = useCallback(() => {
    activeTextEditorRef.current?.flushDraft();
  }, []);
  useEffect(() => {
    const update = (event: Event) => {
      const { identity, dirty } = (event as CustomEvent).detail;
      if (dirty) {
        pendingReference.current = identity;
        markAutosaveDirty("document");
      } else if (pendingReference.current === identity) pendingReference.current = null;
    };
    window.addEventListener('inline-reference-draft',update);
    return () => window.removeEventListener('inline-reference-draft',update);
  },[saveCoordinator]);
  const selectedCollectionKey = selectedPath ? buildCollectionKey(selectedPath, collectionPath) : null;
  const activeCollectionKey = selectedPath ? collectionConfigKey(selectedPath, collectionPath) : null;
  const activeSidebarPreferences = useMemo(() => (
    resolveActiveSidebarPreferences(files, selectedViewProfileName, selectedViewProfile, window.localStorage)
  ), [files, selectedViewProfileName, selectedViewProfile.sidebarTree, selectedViewProfile.fileOrder, uiRevision]);
  const orderedFiles = useMemo(() => {
    const sidebarTree = applySidebarTreePreferences(buildSidebarTree(files), activeSidebarPreferences.sidebarTree) as SidebarTreeNodeLike[];
    return flattenSidebarTreeFiles(sidebarTree);
  }, [activeSidebarPreferences.sidebarTree, files]);

  useEffect(() => { modelRef.current = model; }, [model]);
  useEffect(() => { filesRef.current = files; }, [files]);
  useEffect(() => {
    setValidationIssueOverrides({});
  }, [selectedPath, collectionPath]);
  useEffect(() => { activeProjectIdRef.current = activeProjectId; }, [activeProjectId]);
  useEffect(() => { selectedPathRef.current = selectedPath; }, [selectedPath]);
  useEffect(() => { collectionPathRef.current = collectionPath; }, [collectionPath]);
  useEffect(() => { dataDirtyRef.current = dataDirty; }, [dataDirty]);
  useEffect(() => { viewConfigRef.current = viewConfig; }, [viewConfig]);
  useEffect(() => { viewConfigDirtyRef.current = viewConfigDirty; }, [viewConfigDirty]);
  useEffect(() => { profileDirtyRef.current = profileDirty; }, [profileDirty]);
  useEffect(() => { viewDraftDirtyRef.current = viewDraftDirty; }, [viewDraftDirty]);
  useEffect(() => { selectedViewProfileNameRef.current = selectedViewProfileName; }, [selectedViewProfileName]);
  useEffect(() => { selectedViewProfileRef.current = selectedViewProfile; }, [selectedViewProfile]);
  useEffect(() => { bridgePortRef.current = bridgePort; }, [bridgePort]);
  useEffect(() => { serviceLifecycleStateRef.current = serviceLifecycleState; }, [serviceLifecycleState]);
  useEffect(() => { detailOpenRef.current = detailOpen; }, [detailOpen]);
  useEffect(() => { primaryKeySyncPlanRef.current = primaryKeySyncPlan; }, [primaryKeySyncPlan]);
  useEffect(() => { autosaveStateRef.current = autosaveState; }, [autosaveState]);
  useEffect(() => { commandSavingRef.current = commandSaving; }, [commandSaving]);
  useEffect(() => { closingRef.current = closing; }, [closing]);
  useEffect(() => { rebuildingRef.current = rebuilding; }, [rebuilding]);
  useEffect(() => { restartingRef.current = restarting; }, [restarting]);
  useEffect(() => {
    document.documentElement.dataset.theme = uiPreferences.activeThemeId;
    document.documentElement.dataset.fontSizeBase = String(uiPreferences.baseFontSize);
    document.documentElement.style.setProperty("--font-size-base", `${uiPreferences.baseFontSize}px`);
  }, [uiPreferences]);
  useEffect(() => {
    if (!flashStatus) return;
    window.sessionStorage.removeItem(transientStatusStorageKey);
    const timer = window.setTimeout(() => setFlashStatus(""), 4000);
    return () => window.clearTimeout(timer);
  }, [flashStatus]);
  useEffect(() => {
    if (!selectedCollectionKey) return;
    setDismissedCandidateKeys((current) => current.filter((key) => key !== selectedCollectionKey));
  }, [viewConfig.primaryKeys, selectedCollectionKey]);
  useEffect(() => () => saveCoordinator.cancel(), [saveCoordinator]);

  function finalizePendingSharedViewUrlResolution(options: { rewriteToCurrent?: boolean; resolvedViewId?: string | null } = {}) {
    if (typeof window === "undefined") return;
    const pending = pendingSharedViewUrlLocationRef.current;
    if (!pending) return;
    const resolution = sharedViewUrlResolutionRef.current;
    const shouldRewrite = options.rewriteToCurrent
      || resolution.invalidProjectId
      || resolution.invalidPath
      || resolution.invalidCollectionPath
      || resolution.invalidViewId;
    if (shouldRewrite) {
      const url = new URL(window.location.href);
      if (activeProjectIdRef.current && selectedPathRef.current) {
        writeSharedViewUrlLocation(url, {
          projectId: activeProjectIdRef.current,
          path: selectedPathRef.current,
          collectionPath: collectionPathRef.current,
          viewId: options.resolvedViewId ?? null,
        });
      } else {
        clearSharedViewUrlLocation(url);
      }
      window.history.replaceState(null, "", url.toString());
    }
    pendingSharedViewUrlLocationRef.current = null;
    sharedViewUrlResolutionRef.current = emptySharedViewUrlResolutionResult();
  }

  function restoreProjectFromUrl(registry: { projects: ProjectDefinition[]; activeProjectId: string | null }) {
    setProjects(registry.projects);
    const pending = pendingSharedViewUrlLocationRef.current;
    const hasUrlProject = Boolean(
      pending?.projectId
      && registry.projects.some((project) => project.id === pending.projectId),
    );
    if (pending?.projectId && !hasUrlProject) {
      sharedViewUrlResolutionRef.current.invalidProjectId = true;
      setFlashStatus("链接中的项目不存在，已打开默认项目。");
    }
    const nextProjectId = hasUrlProject ? pending?.projectId ?? null : registry.activeProjectId;
    if (nextProjectId && nextProjectId === activeProjectIdRef.current && pending?.path) {
      // History can change the file without changing projects.
      setHistoryNavigation(value => value + 1);
    }
    setActiveProjectId(nextProjectId);
  }

  useEffect(() => {
    listProjects()
      .then(restoreProjectFromUrl)
      .catch((error) => setStatus(error.message));
  }, []);

  useEffect(() => {
    function onPopState() {
      pendingSharedViewUrlLocationRef.current = readSharedViewUrlLocation(window.location);
      sharedViewUrlResolutionRef.current = emptySharedViewUrlResolutionResult();
      void listProjects()
        .then(restoreProjectFromUrl)
        .catch((error) => setStatus(error.message));
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    if (!activeProjectId) return;
    void reloadProjectWorkspace(activeProjectId);
  }, [activeProjectId, historyNavigation]);

  useEffect(() => {
    if (!activeProjectId) {
      setNestedSchemaResolver(createNestedSchemaCapabilityResolver());
      return;
    }
    let cancelled = false;
    loadNestedSchemaCapabilities(activeProjectId)
      .then((nestedSchemas) => {
        if (cancelled) return;
        setNestedSchemaResolver(createNestedSchemaCapabilityResolver(nestedSchemas.bindings));
      })
      .catch((error) => {
        if (cancelled) return;
        setNestedSchemaResolver(createNestedSchemaCapabilityResolver());
        setStatus(readErrorMessage(error) ?? "无法加载嵌套 schema capability。");
      });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId]);

  useEffect(() => {
    if (!activeProject) {
      setAutomationProfileState({ rules: [] });
      setAutomationBindingsState({ defaults: {}, bindings: {} });
      return;
    }
    let cancelled = false;
    Promise.all([
      loadAutomationProfile(activeProject.id),
      loadAutomationBindings(activeProject.id),
    ])
      .then(([profile, bindings]) => {
        if (cancelled) return;
        setAutomationProfileState(profile);
        setAutomationBindingsState(bindings);
      })
      .catch((error) => {
        if (cancelled) return;
        setAutomationProfileState({ rules: [] });
        setAutomationBindingsState({ defaults: {}, bindings: {} });
        setStatus(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (cancelled) return;
      });
    return () => {
      cancelled = true;
    };
  }, [activeProject]);

  useEffect(() => {
    if (!selectedViewProfileName) {
      setSelectedViewProfile(emptyUserViewProfile());
      localStorage.removeItem(selectedViewProfileStorageKey);
      setSidebarWidth(readSidebarWidth());
      setDetailPanelWidth(readDetailPanelWidth());
      setDetailDocumentPanelOpen(readDetailDocumentPanelOpen());
      setDetailDocumentPanelWidth(readDetailDocumentPanelWidth());
      setUiPreferences(readLocalUiPreferences(window.localStorage));
      return;
    }
    localStorage.setItem(selectedViewProfileStorageKey, selectedViewProfileName);
    let cancelled = false;
    loadViewProfile(selectedViewProfileName, activeProjectId)
      .then((profile) => {
        if (cancelled) return;
        const normalizedProfile = normalizeUserViewProfile(profile);
        setSelectedViewProfile(normalizedProfile);
        setUiPreferences(resolveUiPreferences(normalizedProfile.appearance));
        setSidebarWidth(clampSidebarWidth(normalizedProfile.sidebarWidth ?? defaultSidebarWidth));
        setDetailPanelWidth(clampDetailPanelWidth(normalizedProfile.detailPanelWidth ?? defaultDetailPanelWidth));
        setDetailDocumentPanelOpen(normalizedProfile.detailDocumentPanelOpen ?? false);
        setDetailDocumentPanelWidth(clampDetailDocumentPanelWidth(normalizedProfile.detailDocumentPanelWidth ?? defaultDetailDocumentPanelWidth));
      })
      .catch((error) => {
        if (!cancelled) setStatus(error.message);
      });
    return () => { cancelled = true; };
  }, [selectedViewProfileName, activeProjectId]);

  useEffect(() => {
    if (!selectedPath || !viewConfig.documentFiles[selectedPath]?.docRoot) {
      setDocumentIndex({ docRoot: null, entries: {} });
      setDocumentIndexError(null);
      return;
    }
    let cancelled = false;
    setDocumentIndexError(null);
    loadDocumentIndex(selectedPath, activeProjectId, {refresh:true})
      .then((response) => {
        if (cancelled) return;
        setDocumentIndex(response);
      })
      .catch((error) => {
        if (cancelled) return;
        setDocumentIndex({ docRoot: viewConfig.documentFiles[selectedPath]?.docRoot ?? null, entries: {} });
        setDocumentIndexError(error instanceof Error ? error.message : String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPath, activeProjectId, viewConfig.documentFiles]);

  async function loadLookupDocument(path: string, signal?: AbortSignal) {
    const offer = offerLookupRef.current;
    const result = await loadDocument(path, activeProjectId, signal ? { signal, priority: "background" } : {});
    if (offer && offer === offerLookupRef.current && !signal?.aborted) offer(result);
    return result;
  }

  async function reloadProjectWorkspace(projectId: string) {
    const requestId = ++workspaceLoadRequestRef.current;
    fingerprintWarmupAbortRef.current?.abort();
    const warmupController = new AbortController();
    fingerprintWarmupAbortRef.current = warmupController;
    offerLookupRef.current = null;
    let warming = false;
    invalidateProjectReads(projectId);
    const isCurrentRequest = () => requestId === workspaceLoadRequestRef.current;
    const previousFiles = loadedProjectIdRef.current === projectId ? filesRef.current : [];
    const previousFingerprintScope=loadedFingerprintScopeRef.current;
    try {
      flushActiveTextEditorDraft();
      const flushResult = await saveCoordinator.flush("flush");
      if (!isCurrentRequest() || (flushResult.outcome !== "saved" && flushResult.outcome !== "idle")) return;
      resetWorkspaceState();
      const profileNameForInitialOrder = selectedViewProfileNameRef.current;
      const [nextFiles, nextConfig, nextSharedViewsConfig, nextProfiles, nextProfile, nextRegistry] = await Promise.all([
        listFiles(projectId),
        loadViewConfig(projectId),
        loadSharedViews(projectId),
        listViewProfiles(projectId),
        profileNameForInitialOrder ? loadViewProfile(profileNameForInitialOrder, projectId) : Promise.resolve(null),
        listProjects(),
      ]);
      if (!isCurrentRequest()) return;
      let migratedConfig = nextConfig;
      let migratedSharedViewsConfig = nextSharedViewsConfig;
      let migratedLocalSharedViewDrafts = readLocalSharedViewDrafts(window.localStorage);
      let normalizedInitialProfile = profileNameForInitialOrder ? normalizeUserViewProfile(nextProfile) : null;
      const pageContextState = readPageContextState(window.localStorage);
      let currentPageContext = readProjectPageContext(pageContextState, projectId);
      const projectDefinition=nextRegistry.projects.find(item=>item.id===projectId);
      if(!projectDefinition)throw new Error("项目配置已变化，请刷新项目列表。");
      const fingerprintScope=fingerprintProjectScope(projectDefinition);
      let fingerprintCache = readFingerprintCache(window.localStorage,fingerprintScope);
      const fingerprints = createFingerprintReader(
        (file:DataFile, signal:AbortSignal) => loadDocument(file.path,projectId,{signal,priority:"background"}),
        (file:DataFile) => {
          const current = modelRef.current;
          if (!isCurrentRequest() || loadedProjectIdRef.current !== projectId ||
              !current || current.sourcePath !== file.path || savedDocumentRootRef.current == null) return null;
          return {root:savedDocumentRootRef.current,documentEtag:current.documentEtag};
        },
      );
      const filesByPath = new Map(nextFiles.map(file => [file.path, file]));
      offerLookupRef.current = document => {
        if (!isCurrentRequest() || loadedProjectIdRef.current !== projectId) return;
        const file = filesByPath.get(document.sourcePath);
        if (file) fingerprints.offer(file, document);
      };
      const rememberedFiles=selectFingerprintMigrationBaseline(previousFiles,previousFingerprintScope,fingerprintScope,fingerprintCache);
      const commitWorkspaceConfiguration=()=>{
      if (!isCurrentRequest()) return;
      setFiles(nextFiles);
      filesRef.current = nextFiles;
      setViewConfig(migratedConfig);
      viewConfigRef.current = migratedConfig;
      commitSharedViewsConfig(migratedSharedViewsConfig);
      setLocalSharedViewDrafts(migratedLocalSharedViewDrafts);
      setViewProfiles(nextProfiles);
      if (profileNameForInitialOrder && normalizedInitialProfile && selectedViewProfileNameRef.current === profileNameForInitialOrder) {
        const normalizedProfile = normalizedInitialProfile;
        setSelectedViewProfile(normalizedProfile);
        selectedViewProfileRef.current = normalizedProfile;
        profileDirtyRef.current = false;
        setProfileDirty(false);
        setUiPreferences(resolveUiPreferences(normalizedProfile.appearance));
        setSidebarWidth(clampSidebarWidth(normalizedProfile.sidebarWidth ?? defaultSidebarWidth));
        setDetailPanelWidth(clampDetailPanelWidth(normalizedProfile.detailPanelWidth ?? defaultDetailPanelWidth));
        setDetailDocumentPanelOpen(normalizedProfile.detailDocumentPanelOpen ?? false);
        setDetailDocumentPanelWidth(clampDetailDocumentPanelWidth(normalizedProfile.detailDocumentPanelWidth ?? defaultDetailDocumentPanelWidth));
      } else if (!profileNameForInitialOrder) {
        setUiPreferences(readLocalUiPreferences(window.localStorage));
        setDetailDocumentPanelOpen(readDetailDocumentPanelOpen());
        setDetailDocumentPanelWidth(readDetailDocumentPanelWidth());
      }
      };
      commitWorkspaceConfiguration();
      const initialTree=buildResolvedSidebarTree(nextFiles,profileNameForInitialOrder,normalizedInitialProfile,window.localStorage);
      // First paint may consume the pending URL while migration detection is still running.
      // Both passes must resolve the same navigation, even after that ref is cleared.
      const pendingUrlLocation = pendingSharedViewUrlLocationRef.current;
      const urlPathCandidate = pendingUrlLocation?.projectId && pendingUrlLocation.projectId !== projectId
        ? null
        : pendingUrlLocation?.path ?? null;
      const validUrlPath = urlPathCandidate && nextFiles.some(file => file.path === urlPathCandidate)
        ? urlPathCandidate
        : null;
      if (urlPathCandidate && !validUrlPath) sharedViewUrlResolutionRef.current.invalidPath = true;
      const initialRemembered=validUrlPath??currentPageContext.selectedPath??selectedPathRef.current;
      const earlyPath=initialRemembered&&!nextFiles.some(file=>file.path===initialRemembered)?null:findSidebarFallbackFilePath(initialTree,initialRemembered);
      if(earlyPath){
        loadedProjectIdRef.current=projectId;loadedFingerprintScopeRef.current=fingerprintScope;
        const targetCollection = earlyPath === validUrlPath
          ? pendingUrlLocation?.collectionPath ?? "$"
          : earlyPath === currentPageContext.selectedPath ? currentPageContext.collectionPath : undefined;
        const earlyOpened = await openDocumentAt(earlyPath, targetCollection, undefined, false, projectId);
        if (earlyPath === validUrlPath && earlyOpened && earlyOpened.collectionPath !== targetCollection)
          sharedViewUrlResolutionRef.current.invalidCollectionPath = true;
      }
      if(!isCurrentRequest())return;
      const migrationOpenRequest=openRequestRef.current;
      let migrationApplied=false;
      if (rememberedFiles.length) {
        const migrationSignal=AbortSignal.any([warmupController.signal,AbortSignal.timeout(10000)]);
        const detection = await detectPathMigrations({
          previousFiles: rememberedFiles,
          nextFiles,
          fingerprintCache,
          readFingerprint: (file: DataFile) => fingerprints.read(file, migrationSignal),
        });
        if (!isCurrentRequest() || warmupController.signal.aborted) return;
        if(detection.report.skipped.some((item:any)=>item.reason==='fingerprint-read-failed'))setStatus('文件迁移检测未完成，原配置和选择已保留。');
        const migrations = detection.migrations as PathMigration[];
        if (migrations.length) {
          if(openRequestRef.current!==migrationOpenRequest||dataDirtyRef.current||viewConfigDirtyRef.current||profileDirtyRef.current)return;
          const migrationPageContext=readPageContextState(window.localStorage);
          const context = buildPathRewriteContext({
            migrations,
            viewConfig: migratedConfig,
            sharedViewsConfig: migratedSharedViewsConfig,
            profile: normalizedInitialProfile,
            localSharedViewDrafts: migratedLocalSharedViewDrafts,
            pageContext: currentPageContext,
            localStorage: window.localStorage,
          });
          const profileResult = normalizedInitialProfile
            ? applyProfilePathMigrations(normalizedInitialProfile, migrations, context)
            : null;
          const sharedViewsResult = rewriteSharedViewsConfig(migratedSharedViewsConfig, migrations, context);
          const viewConfigResult = applyViewConfigPathMigrations(migratedConfig, migrations);
          const pageContextResult = applyPageContextPathMigrations(currentPageContext, migrations, context);

          await Promise.all([
            profileResult?.changed && profileNameForInitialOrder
              ? saveViewProfile(profileNameForInitialOrder, profileResult.value as UserViewProfile, projectId, nextProfile)
              : Promise.resolve(),
            sharedViewsResult.changed
              ? saveSharedViews(sharedViewsResult.value as SharedViewsConfig, projectId, nextSharedViewsConfig)
              : Promise.resolve(),
            viewConfigResult.changed
              ? saveViewConfig(viewConfigResult.value as ViewConfig, projectId, nextConfig)
              : Promise.resolve(),
          ]);

          if (!isCurrentRequest()) return;
          if(openRequestRef.current!==migrationOpenRequest||dataDirtyRef.current||viewConfigDirtyRef.current||profileDirtyRef.current)return;
          migrationApplied=true;
          migratedConfig = viewConfigResult.value as ViewConfig;
          migratedSharedViewsConfig = sharedViewsResult.value as SharedViewsConfig;
          normalizedInitialProfile = (profileResult?.value as UserViewProfile | undefined) ?? normalizedInitialProfile;
          const localResult = applyLocalPathMigrations(window.localStorage, migrations, context);
          migratedLocalSharedViewDrafts = readLocalSharedViewDrafts(window.localStorage);
          if (pageContextResult.changed) {
            const latestPageContext=readPageContextState(window.localStorage);
            if(JSON.stringify(latestPageContext.projects[projectId])!==JSON.stringify(migrationPageContext.projects[projectId]))return;
            latestPageContext.projects[projectId] = pageContextResult.value as ProjectPageContextState;
            writePageContextState(window.localStorage, latestPageContext);
            currentPageContext = pageContextResult.value as ProjectPageContextState;
          }
          const migratedFingerprintCache = migrateFingerprintCache(fingerprintCache, migrations);
          fingerprintCache = migratedFingerprintCache.value;
          writeFingerprintCache(window.localStorage, fingerprintCache, fingerprintScope);
          if (localResult.changed || viewConfigResult.changed || sharedViewsResult.changed || profileResult?.changed || pageContextResult.changed) {
            setStatus(`已迁移 ${migrations.length} 个移动文件的视图配置。`);
          }
        }
      }
      if(migrationApplied)commitWorkspaceConfiguration();
      const sidebarTree = buildResolvedSidebarTree(nextFiles, profileNameForInitialOrder, normalizedInitialProfile, window.localStorage);
      const rememberedPath = validUrlPath ?? currentPageContext.selectedPath ?? selectedPathRef.current;
      const missingRememberedPath = rememberedPath && !nextFiles.some(file=>file.path===rememberedPath);
      const preferredPath = missingRememberedPath ? null : findSidebarFallbackFilePath(
        sidebarTree,
        rememberedPath,
      );
      if (!isCurrentRequest()) return;
      loadedProjectIdRef.current = projectId;
      if (preferredPath && preferredPath !== earlyPath && openRequestRef.current === migrationOpenRequest) {
        const targetCollection = preferredPath === validUrlPath
          ? (pendingUrlLocation?.collectionPath ?? "$")
          : preferredPath === currentPageContext.selectedPath
            ? currentPageContext.collectionPath
            : undefined;
        const opened = await openDocumentAt(preferredPath, targetCollection, undefined, false, projectId);
        if (
          pendingUrlLocation
          && preferredPath === validUrlPath
          && opened
          && opened.collectionPath !== (pendingUrlLocation.collectionPath ?? "$")
        ) {
          sharedViewUrlResolutionRef.current.invalidCollectionPath = true;
        }
      }
      if (!isCurrentRequest()) return;
      loadedProjectIdRef.current = projectId;
      loadedFingerprintScopeRef.current=fingerprintScope;
      if (missingRememberedPath) setStatus(`原文件 ${rememberedPath} 已缺失，无法确认迁移，请选择文件。`);
      warming = true;
      window.setTimeout(()=>{
        if(!isCurrentRequest()||warmupController.signal.aborted)return;
        void fingerprints.warm(fingerprintCache,nextFiles,warmupController.signal).then(result=>{
          if(!isCurrentRequest()||warmupController.signal.aborted)return;
          if(result.changed)writeFingerprintCache(window.localStorage,result.value,fingerprintScope);
          const failed=result.errors.find(({error})=>!isReadInterruption(error));
          if(failed)setStatus("文件指纹后台更新失败："+failed.path+" "+String(failed.error instanceof Error ? failed.error.message : failed.error));
        }).catch(error=>{if(!isReadInterruption(error)&&isCurrentRequest())setStatus('文件指纹后台更新失败：'+String(error.message));})
          .finally(()=>{if(isCurrentRequest())offerLookupRef.current=null;});
      },0);
    } catch (error) {
      if (isCurrentRequest()) setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      if (!warming && isCurrentRequest()) offerLookupRef.current = null;
    }
  }

  function resetWorkspaceState() {
    saveScopeEpochRef.current += 1;
    openRequestRef.current += 1;
    documentReadAbortRef.current?.abort();
    invalidateDependencyLoads();
    loadedProjectIdRef.current = null;
    clearEntryActionFeedback();
    setFiles([]);
    setSelectedPath(null);
    setModel(null);
    savedDocumentRootRef.current = null;
    setCollectionPath("$");
    setSelectedRowIndex(null);
    setSelectedRowIdState(null);
    setDetailOpen(false);
    setDataDirty(false);
    dataDirtyRef.current = false;
    setViewConfigDirty(false);
    viewConfigDirtyRef.current = false;
    setProfileDirty(false);
    profileDirtyRef.current = false;
    setViewDraftDirty(false);
    setScrollRestoreKey(null);
    setInitialScrollPosition(null);
    setAutosaveState("idle");
    autosaveStateRef.current = "idle";
    saveCoordinator.cancel();
    setViewConfig(emptyProjectViewConfig());
    viewConfigRef.current = emptyProjectViewConfig();
    commitSharedViewsConfig(emptySharedViewsConfig());
    setLocalSharedViewDrafts(readLocalSharedViewDrafts(window.localStorage));
    setViewProfiles([]);
    setDocumentIndex({ docRoot: null, entries: {} });
    setDocumentIndexError(null);
    setActiveDocumentFieldName(null);
    setDocumentContent(null);
    setDocumentContentLoading(false);
    setDocumentContentError(null);
    setDependencyLoadState({});
    setRelationIndexes(current => reuseEquivalentRelationIndexes(current, {}));
    setRelationOptions({});
    setRelationBacklinks([]);
    setBacklinkColumns([]);
    setBacklinkValuesByRowIdState({});
    setPrimaryKeyImpacts({});
    setPrimaryKeySyncPlan(null);
    setPrimaryKeySyncDialogOpen(false);
    setPrimaryKeySyncResult(null);
    primaryKeySyncSnapshotRef.current = null;
    setRelationConfigField(null);
    setFieldPresentationField(null);
    setPendingDeleteRow(null);
    setPendingDeleteField(null);
    setAddFieldOpen(false);
    setDismissedCandidateKeys([]);
    setPrimaryKeyCandidateDialogOpen(false);
  }

  async function selectProject(projectId: string) {
    if (projectManagementBusyRef.current) return;
    if (projectId === activeProjectId) return;
    try {
      if (!(await flushBeforeDocumentTransition())) return;
      switchProjectAfterGuard(projectId);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function switchProjectAfterGuard(projectId: string) {
    invalidateDependencyLoads();
    workspaceLoadRequestRef.current += 1;
    openRequestRef.current += 1;
    const url = writeProjectUrlLocation(window.location, projectId);
    window.history.pushState(null, "", url.toString());
    pendingSharedViewUrlLocationRef.current = null;
    sharedViewUrlResolutionRef.current = emptySharedViewUrlResolutionResult();
    activeProjectIdRef.current = projectId;
    missingCurrentProjectRef.current = false;
    setActiveProjectId(projectId);
  }

  function applyProjectRegistry(registry: ProjectRegistry) {
    const current = activeProjectIdRef.current;
    missingCurrentProjectRef.current = !!current && !registry.projects.some(project => project.id === current);
    setProjects(registry.projects);
    setProjectRegistryUncertain(false);
    if (missingCurrentProjectRef.current) {
      workspaceLoadRequestRef.current += 1;
      openRequestRef.current += 1;
      setProjectManagementError("当前项目已从列表移除，编辑草稿已保留。请重新添加原目录后保存，再切换项目。");
    }
  }

  async function refreshProjectRegistry() {
    if (projectManagementBusyRef.current) return;
    projectManagementBusyRef.current = true; setProjectManagementBusy(true);
    try { setProjectManagementError(null); applyProjectRegistry(await listProjects()); }
    catch (error) {
      setProjectRegistryUncertain(true);
      setProjectManagementError(`无法确认项目列表，请刷新重试：${error instanceof Error ? error.message : String(error)}`);
    } finally { projectManagementBusyRef.current = false; setProjectManagementBusy(false); }
  }

  function openProjectManager() {
    setProjectManagerOpen(true);
    void refreshProjectRegistry();
  }

  useEffect(() => {
    const onFocus = () => { void refreshProjectRegistry(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  async function runProjectManagement(operation: () => Promise<void>, reconcile?: (registry: ProjectRegistry) => boolean) {
    if (projectManagementBusyRef.current || projectRegistryUncertain) return;
    projectManagementBusyRef.current = true; setProjectManagementBusy(true); setProjectManagementError(null);
    try { await operation(); }
    catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        const registry = await listProjects();
        const confirmed = reconcile?.(registry) ?? false;
        applyProjectRegistry(registry);
        setProjectManagementError(confirmed ? null : message);
        if (confirmed) { setStatus("已重新读取并确认项目操作结果。"); return; }
      }
      catch { setProjectRegistryUncertain(true); setProjectManagementError(`${message}；保存结果待确认，请刷新列表后继续。`); }
      setStatus(message);
    } finally { projectManagementBusyRef.current = false; setProjectManagementBusy(false); }
  }

  async function reorderProjectList(projectIds: string[]) {
    await runProjectManagement(async () => {
      const result = await reorderProjects(projectIds) as { registry: ProjectRegistry };
      applyProjectRegistry(result.registry);
    });
  }

  async function removeProjectFromList(project: ProjectDefinition) {
    if (!window.confirm(`从列表移除“${project.name}”？\n${project.root}\n\n不会删除项目文件、数据或配置。`)) return;
    const removingCurrent = project.id === activeProjectIdRef.current;
    await runProjectManagement(async () => {
      if (removingCurrent && !(await flushBeforeDocumentTransition())) {
        setProjectManagementError("当前编辑尚未保存，请完成保存后再移除。"); return;
      }
      const result = await deleteProject(project.id) as { registry: ProjectRegistry };
      if (removingCurrent) switchProjectAfterGuard(result.registry.projects[0].id);
      applyProjectRegistry(result.registry);
    }, registry => {
      if (registry.projects.some(candidate => candidate.id === project.id)) return false;
      if (removingCurrent && registry.projects.length) switchProjectAfterGuard(registry.projects[0].id);
      return true;
    });
  }

  async function saveProjectSettings(project: ProjectDefinition) {
    try {
      const result = await updateProject(project) as { registry?: { projects: ProjectDefinition[]; activeProjectId: string | null } };
      const registry = result.registry ?? await listProjects();
      setProjects(registry.projects);
      const currentProjectId = activeProjectIdRef.current;
      if (currentProjectId && registry.projects.some((candidate) => candidate.id === currentProjectId)) {
        await reloadProjectWorkspace(currentProjectId);
      }
      setProjectSettingsOpen(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function createProjectFromSettings(input: { name: string; root: string }) {
    await runProjectManagement(async () => {
      // A removed project's draft can be saved only after its root is registered again.
      const restoringMissing = missingCurrentProjectRef.current;
      if (!restoringMissing && !(await flushBeforeDocumentTransition())) {
        setProjectManagementError("当前编辑尚未保存，请完成保存后再添加。"); return;
      }
      const created = await createProject({ name: input.name, root: input.root }) as { project: ProjectDefinition; registry: ProjectRegistry };
      applyProjectRegistry(created.registry);
      if (!restoringMissing) switchProjectAfterGuard(created.project.id);
      setAddProjectOpen(false);
    });
  }

  useEffect(() => {
    function onPageHide() {
      flushActiveTextEditorDraft();
      void saveCoordinator.flush("flush");
    }
    function guardReferenceDraft(event:BeforeUnloadEvent) {
      if (!Object.keys(referenceTargets.current).length ||
          (!pendingReference.current && !dataDirtyRef.current)) return;
      event.preventDefault();
      event.returnValue=true;
      onPageHide();
    }
    window.addEventListener("beforeunload",guardReferenceDraft);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("beforeunload",guardReferenceDraft);
      window.removeEventListener("pagehide",onPageHide);
    };
  }, [flushActiveTextEditorDraft, saveCoordinator]);

  useEffect(() => {
    return () => {
      if (disconnectConfirmTimerRef.current != null) {
        window.clearTimeout(disconnectConfirmTimerRef.current);
      }
      invalidateDependencyLoads();
    };
  }, []);

  useEffect(() => {
    if (!selectedPath || !model) return;
    const scheduledRequest = relationIndexRequestRef.current;
    const timeoutMs = deferRelationWarmupRef.current ? 120 : 0;
    deferRelationWarmupRef.current = false;
    // Never compute a dependency in layout: even same-file lookups may be expensive.
    scheduleDeferredTask(relationWarmupHandleRef, () => {
      void loadRelationIndexes(viewConfig, scheduledRequest);
    }, timeoutMs);
    return () => invalidateDependencyLoads("relations");
  }, [dependencyLoadContext]);

  useEffect(() => {
    async function syncHealth() {
      try {
        const health = await checkEditorHealth();
        if (Number.isInteger(Number(health.bridgePort)) && Number(health.bridgePort) > 0) {
          setBridgePort(Number(health.bridgePort));
        }
      } catch {}
    }
    void syncHealth();
  }, []);

  useEffect(() => {
    if (!selectedPath || !model) return;
    const scheduledRequest = backlinkRequestRef.current;
    const timeoutMs = deferBacklinkWarmupRef.current ? 120 : 0;
    deferBacklinkWarmupRef.current = false;
    // Never compute a dependency in layout: even same-file lookups may be expensive.
    scheduleDeferredTask(backlinkWarmupHandleRef, () => {
      void loadBacklinkGridData(scheduledRequest);
    }, timeoutMs);
    return () => invalidateDependencyLoads("backlinks");
  }, [dependencyLoadContext]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void persistChanges();
      }
      if (event.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>(".search-box input")?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    function onRecoverableRequest(event: Event) {
      const detail = event instanceof CustomEvent ? event.detail : null;
      if (!detail || typeof detail !== "object") return;
      if ("status" in detail && detail.status !== "failure") {
        healthFailureCountRef.current = 0;
        return;
      }
      const url = "url" in detail ? String(detail.url ?? "") : "";
      if (!isRecoverableNetworkFailureUrl(url)) return;
      const message =
        detail && typeof detail === "object" && "message" in detail ? String(detail.message) : "服务连接已断开";
      scheduleDisconnectConfirmation(message);
    }
    window.addEventListener(recoverableRequestEventName, onRecoverableRequest as EventListener);
    return () => window.removeEventListener(recoverableRequestEventName, onRecoverableRequest as EventListener);
  }, []);

  useEffect(() => {
    if (serviceLifecycleState !== "running") return;
    const timer = window.setInterval(() => {
      void probeEditorHealth();
    }, 12000);
    return () => window.clearInterval(timer);
  }, [serviceLifecycleState]);

  async function flushBeforeDocumentTransition() {
    if (missingCurrentProjectRef.current) {
      setStatus("当前项目已从列表移除，请重新添加原目录后保存草稿。"); return false;
    }
    const projectId = activeProjectIdRef.current;
    const profileName = selectedViewProfileNameRef.current;
    const epoch = saveScopeEpochRef.current;
    flushActiveTextEditorDraft();
    try {
      while (true) {
        const result = await saveCoordinator.flush("flush");
        if (result.outcome !== "saved" && result.outcome !== "idle") return false;
        await flushPendingProfileSave();
        if (projectId !== activeProjectIdRef.current || profileName !== selectedViewProfileNameRef.current || epoch !== saveScopeEpochRef.current) return false;
        if (!collectAutosaveDirtyDomains().length && !profileSavePromiseRef.current) return true;
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  async function openFile(path: string) {
    if (!(await flushBeforeDocumentTransition())) return;
    await openDocumentAt(path, undefined, undefined, false, activeProjectId);
  }

  async function probeEditorHealth() {
    if (serviceLifecycleStateRef.current !== "running") return;
    try {
      const health = await checkEditorHealth();
      healthFailureCountRef.current = 0;
      if (Number.isInteger(Number(health.bridgePort)) && Number(health.bridgePort) > 0) {
        setBridgePort(Number(health.bridgePort));
      }
    } catch (error) {
      scheduleDisconnectConfirmation(error instanceof Error ? error.message : String(error));
    }
  }

  async function waitForEditorHealthState(target: "up" | "down", timeoutMs: number, pollMs: number) {
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      try {
        const health = await checkEditorHealth();
        if (Number.isInteger(Number(health.bridgePort)) && Number(health.bridgePort) > 0) {
          setBridgePort(Number(health.bridgePort));
        }
        if (target === "up") return true;
      } catch {
        if (target === "down") return true;
      }
      await new Promise((resolve) => window.setTimeout(resolve, pollMs));
    }
    return false;
  }

  async function recoverEditorService(port: number, options: { expectShutdownFirst?: boolean; timeoutMs?: number } = {}) {
    const {
      expectShutdownFirst = false,
      timeoutMs = 15000,
    } = options;
    const canUseHealthRecovery = expectShutdownFirst
      ? await waitForEditorHealthState("down", 5000, 150)
      : true;
    const recoveryCandidates: Promise<unknown>[] = [reopenEditor(port)];
    if (canUseHealthRecovery) {
      recoveryCandidates.push((async () => {
        const recovered = await waitForEditorHealthState("up", timeoutMs, 250);
        if (!recovered) throw new Error("Timed out waiting for editor service to recover.");
      })());
    }
    await Promise.race([
      Promise.any(recoveryCandidates),
      new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error("Timed out waiting for editor service to recover.")), timeoutMs);
      }),
    ]);
  }

  function isRecoverableNetworkFailureUrl(url: string) {
    if (!url) return true;
    if (url.includes("/api/rebuild") || url.includes("/api/shutdown")) return false;
    return url.startsWith("/api/") || url.includes("/api/health");
  }

  function scheduleDisconnectConfirmation(message: string) {
    if (manualClosedRef.current || serviceLifecycleStateRef.current !== "running") return;
    if (disconnectConfirmTimerRef.current != null) return;
    disconnectConfirmTimerRef.current = window.setTimeout(() => {
      disconnectConfirmTimerRef.current = null;
      void confirmRepeatedHealthFailure(message);
    }, 800);
  }

  async function confirmRepeatedHealthFailure(message: string) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const health = await checkEditorHealth();
        healthFailureCountRef.current = 0;
        if (Number.isInteger(Number(health.bridgePort)) && Number(health.bridgePort) > 0) {
          setBridgePort(Number(health.bridgePort));
        }
        return;
      } catch {
        healthFailureCountRef.current += 1;
        await new Promise((resolve) => window.setTimeout(resolve, 300));
      }
    }
    await confirmUnexpectedDisconnect(message);
  }

  function hasUnsavedChanges() {
    return !!pendingReference.current || dataDirtyRef.current || viewConfigDirtyRef.current || profileDirtyRef.current || viewDraftDirtyRef.current;
  }

  function markAutosaveDirty(domain: AutosaveDomain) {
    saveRevisionRef.current[domain] += 1;
    saveCoordinator.markDirty(domain);
  }

  function collectAutosaveDirtyDomains(): AutosaveDomain[] {
    const dirtyDomains: AutosaveDomain[] = [];
    if (dataDirtyRef.current || pendingReference.current) dirtyDomains.push("document");
    if (viewConfigDirtyRef.current) dirtyDomains.push("project-config");
    if (profileDirtyRef.current && selectedViewProfileNameRef.current) dirtyDomains.push("profile");
    return dirtyDomains;
  }

  async function confirmUnexpectedDisconnect(initialMessage: string) {
    if (manualClosedRef.current || serviceLifecycleStateRef.current === "closed") return;
    if (disconnectFlowPromiseRef.current) return disconnectFlowPromiseRef.current;
    const flow = (async () => {
      try {
        const health = await checkEditorHealth();
        healthFailureCountRef.current = 0;
        if (Number.isInteger(Number(health.bridgePort)) && Number(health.bridgePort) > 0) {
          setBridgePort(Number(health.bridgePort));
        }
        return;
      } catch {}

      try {
        await checkRecoveryBridgeHealth(bridgePortRef.current);
      } catch (error) {
        setDisconnectMessage(error instanceof Error ? error.message : initialMessage);
        setServiceLifecycleState("bridgeUnavailable");
        return;
      }

      if (autoRecoverAttemptedRef.current) {
        setDisconnectMessage(initialMessage);
        setServiceLifecycleState("disconnected");
        return;
      }

      autoRecoverAttemptedRef.current = true;
      setDisconnectMessage(initialMessage);
      setServiceLifecycleState("recovering");
      try {
        await reopenEditor(bridgePortRef.current);
        if (hasUnsavedChanges()) {
          setServiceLifecycleState("recoveredPendingReload");
          return;
        }
        window.location.reload();
      } catch (error) {
        setDisconnectMessage(error instanceof Error ? error.message : String(error));
        setServiceLifecycleState("disconnected");
      }
    })().finally(() => {
      disconnectFlowPromiseRef.current = null;
    });
    disconnectFlowPromiseRef.current = flow;
    return flow;
  }

  async function openDocumentAt(
    path: string,
    targetCollection?: string,
    targetRowIndex?: number,
    openDetailPanel = false,
    projectId = activeProjectId,
    targetRowId?: string | null,
    preserveEntryActionFeedback = false,
  ): Promise<{ path: string; collectionPath: string; rowId: string | null } | null> {
    if (missingCurrentProjectRef.current) return null;
    const requestId = openRequestRef.current + 1;
    openRequestRef.current = requestId;
    selectedPathRef.current = path;
    invalidateDependencyLoads();
    setDependencyLoadState({});
    if (!preserveEntryActionFeedback) clearEntryActionFeedback();
    setSelectedPath(path);
    setModel(null);
    modelRef.current = null;
    deferRelationWarmupRef.current = true;
    deferBacklinkWarmupRef.current = true;
    setRelationIndexes(current => reuseEquivalentRelationIndexes(current, {}));
    setRelationOptions({});
    setBacklinkColumns([]);
    setBacklinkValuesByRowIdState({});
    savedDocumentRootRef.current = null;
    setCollectionPath("$");
    setSelectedRowIndex(null);
    setSelectedRowIdState(null);
    setDetailOpen(false);
    setStatus(`正在读取 ${path}…`);
    documentReadAbortRef.current?.abort();
    const readController = new AbortController();
    documentReadAbortRef.current = readController;
    let documentModel: DocumentModel;
    let savedRoot: unknown;
    try {
      const [loaded,templates]=await Promise.all([
        loadDocument(path, projectId, {fresh:true,signal:readController.signal}),
        readJson('/api/inline-template-definitions?'+new URLSearchParams({projectId:projectId??'',file:path}),{signal:readController.signal}),
      ]);
      if(!Array.isArray(templates.templates))throw new Error('编辑配置格式无效。');
      savedRoot = await prepareSavedRoot(loaded.root,readController.signal);
      if(requestId!==openRequestRef.current)return null;
      applyTemplates(path,projectId,templates.templates);
      documentModel=loaded;
    } catch (error) {
      if (requestId !== openRequestRef.current || readController.signal.aborted) return null;
      if (shouldRetryWithFallbackFile(error)) {
        const sidebarTree = buildResolvedSidebarTree(files, selectedViewProfileNameRef.current, selectedViewProfileRef.current, window.localStorage);
        const fallbackPath = findSidebarFallbackFilePath(sidebarTree, path);
        if (fallbackPath && fallbackPath !== path) {
          return openDocumentAt(fallbackPath, undefined, undefined, false, projectId);
        }
      }
      selectedPathRef.current = null;
      setSelectedPath(null);
      setStatus(error instanceof Error ? error.message : String(error));
      return null;
    }
    if (requestId !== openRequestRef.current) return null;
    if (documentModel.collections.some(collection=>collection.rowCount>512)) {
      await yieldToBrowser();
      if(requestId!==openRequestRef.current || readController.signal.aborted)return null;
    }
    const nextCollection = resolveDocumentCollection(documentModel, targetCollection);
    const nextRows = getRows(documentModel, nextCollection) as DataRecord[];
    // Start the shared directory before the first visible cells request it.
    if (nextRows.length > 512) {
      for (const template of referenceTemplates.current) {
        if (template.file === path && template.collection === nextCollection && template.references) {
          referenceDirectory(template.references);
        }
      }
    }
    const nextStore = buildDocumentStoreTyped({ documentId: path, model: documentModel });
    if (nextRows.length>512) {
      await yieldToBrowser();
      if(requestId!==openRequestRef.current || readController.signal.aborted)return null;
    }
    prebuiltDocumentStoreRef.current = {
      documentId: path,
      model: documentModel,
      store: nextStore,
    };
    const targetSourceIndex = targetRowId
      ? (nextStore.collections.get(nextCollection)?.sourceIndexByRowId.get(targetRowId) ?? null)
      : null;
    const nextSelectedRowIndex = targetSourceIndex ?? targetRowIndex ?? (nextRows.length ? 0 : null);
    const nextSelectedRowId = targetRowId
      ?? (nextSelectedRowIndex == null ? null : (nextStore.collections.get(nextCollection)?.rowViews[nextSelectedRowIndex]?.rowId ?? null));
    modelRef.current = documentModel;
    savedDocumentRootRef.current = savedRoot;
    referenceChanges.current.reset();
    pendingReference.current = null;
    setModel(documentModel);
    setCollectionPath(nextCollection);
    setSelectedRowIndex(nextSelectedRowIndex);
    setSelectedRowIdState(nextSelectedRowId);
    setDetailOpen(openDetailPanel);
    setDataDirty(false);
    dataDirtyRef.current = false;
    setStatus("");
    return { path, collectionPath: nextCollection, rowId: nextSelectedRowId };
  }

  function finalizeDetailReorderAsyncSegment(segment: "backlinks" | "maintenance") {
    const perfState = detailReorderPerfRef.current;
    if (!perfState.active) return;
    if (segment === "backlinks" && perfState.awaitingBacklinks) {
      markPerf("detail-reorder:after-backlinks");
      measurePerf("detail-reorder:backlinks", "detail-reorder:before-backlinks", "detail-reorder:after-backlinks");
      perfState.awaitingBacklinks = false;
    }
    if (segment === "maintenance" && perfState.awaitingMaintenance) {
      markPerf("detail-reorder:after-maintenance");
      measurePerf("detail-reorder:maintenance", "detail-reorder:before-maintenance", "detail-reorder:after-maintenance");
      perfState.awaitingMaintenance = false;
    }
  }

  const handleDetailReorderProfilerRender = useCallback((
    id: string,
    phase: "mount" | "update" | "nested-update",
    actualDuration: number,
  ) => {
    const perfState = detailReorderPerfRef.current;
    if (!perfState.active || phase === "mount") return;
    if (id === "main-content") {
      recordPerfDuration("detail-reorder:react-main-content:sample", actualDuration);
    }
    if (id === "data-table") {
      recordPerfDuration("detail-reorder:react-data-table:sample", actualDuration);
    }
    if (id === "detail-panel") {
      recordPerfDuration("detail-reorder:react-detail-panel:sample", actualDuration);
    }
    if (id === "view-tabs") {
      recordPerfDuration("detail-reorder:react-view-tabs:sample", actualDuration);
    }
    if (id === "view-filter-bar") {
      recordPerfDuration("detail-reorder:react-view-filter-bar:sample", actualDuration);
    }
    if (id === "primary-key-banner") {
      recordPerfDuration("detail-reorder:react-primary-key-banner:sample", actualDuration);
    }
    if (id === "main-content" && perfState.awaitingMainContentRender) {
      recordPerfDuration("detail-reorder:react-main-content", actualDuration);
      perfState.awaitingMainContentRender = false;
      return;
    }
    if (id === "data-table" && perfState.awaitingTableRender) {
      recordPerfDuration("detail-reorder:react-data-table", actualDuration);
      perfState.awaitingTableRender = false;
      return;
    }
    if (id === "detail-panel" && perfState.awaitingDetailPanelRender) {
      recordPerfDuration("detail-reorder:react-detail-panel", actualDuration);
      perfState.awaitingDetailPanelRender = false;
      return;
    }
    if (id === "view-tabs" && perfState.awaitingViewTabsRender) {
      recordPerfDuration("detail-reorder:react-view-tabs", actualDuration);
      perfState.awaitingViewTabsRender = false;
      return;
    }
    if (id === "view-filter-bar" && perfState.awaitingFilterBarRender) {
      recordPerfDuration("detail-reorder:react-view-filter-bar", actualDuration);
      perfState.awaitingFilterBarRender = false;
      return;
    }
    if (id === "primary-key-banner" && perfState.awaitingPrimaryKeyBannerRender) {
      recordPerfDuration("detail-reorder:react-primary-key-banner", actualDuration);
      perfState.awaitingPrimaryKeyBannerRender = false;
    }
  }, []);

  async function loadMaintenanceInfo() {
    const perfState = detailReorderPerfRef.current;
    if (perfState.active && perfState.awaitingMaintenance) {
      markPerf("detail-reorder:before-maintenance");
    }
    const requestId = maintenanceRequestRef.current + 1;
    maintenanceRequestRef.current = requestId;
    const nextState = await buildMaintenanceLookupState({
      selectedPath,
      collectionPath,
      selectedRow,
      selectedSourceRowIndex,
      selectedRowLabel: maintenanceTitle,
      model,
      rows,
      savedRoot: savedDocumentRootRef.current,
      viewConfig,
      activeProjectId,
      loadDocument: (path) => loadLookupDocument(path),
    });
    if (requestId !== maintenanceRequestRef.current) {
      finalizeDetailReorderAsyncSegment("maintenance");
      return;
    }
    setRelationBacklinks(nextState.relationBacklinks);
    setPrimaryKeyImpacts(nextState.primaryKeyImpacts);
    setPrimaryKeySyncPlan(nextState.primaryKeySyncPlan);
    finalizeDetailReorderAsyncSegment("maintenance");
  }

  function applyTemplates(file:string,projectId:string|null,templates:any[]) {
    referenceTemplates.current=templates;
    referenceTargets.current = {};
    for (const template of templates) {
      if (template.file===file && template.references) {
        referenceTargets.current[template.field]=Object.fromEntries(
          template.references.map((ref:{type:string;version:string})=>[ref.type,ref.version]));
      }
    }
    setInlineTemplateSource({projectId,templates});
  }

  async function refreshReferenceTargets(file:string,projectId:string|null,conflict=false) {
    const request = openRequestRef.current;
    const query = new URLSearchParams({projectId:projectId??'',file});
    const data = await readJson('/api/inline-template-definitions?'+query,{fresh:true});
    const current=()=>request===openRequestRef.current && file===selectedPathRef.current && projectId===activeProjectIdRef.current;
    if (!current()) return;
    if(conflict) {
      for(const template of data.templates) {
        if(template.file!==file || !template.references) continue;
        const old=referenceTemplates.current.find(t=>t.file===file && t.field===template.field && t.collection===template.collection);
        if(!old?.references) continue;
        const next=referenceDirectory(template.references);
        const previous=referenceDirectory(old.references);
        for (const index of [previous,next]) if(!index.ready) await new Promise<void>(resolve=>index.subscribe(resolve));
        if(!current()) return;
        flushActiveTextEditorDraft();
        if(pendingReference.current) throw new Error('请完成输入后重新核对引用');
        if(referenceChanges.current.reconcile(savedDocumentRootRef.current,template,
          (source,saved)=>reconsiderReferences(source,saved,previous,next))) {
          bumpDataRevision(v=>v+1);
          bumpTableRevision(v=>v+1);
          bumpDependencyRevision(v=>v+1);
          markAutosaveDirty('document');
        }
      }
    }
    applyTemplates(file,projectId,data.templates);
  }

  function invalidateDependencyLoads(kind?: "relations" | "backlinks") {
    if (!kind || kind === "relations") {
      relationIndexRequestRef.current += 1;
      cancelDeferredTask(relationWarmupHandleRef.current);
      relationWarmupHandleRef.current = null;
      relationReadAbortRef.current?.abort();
    }
    if (!kind || kind === "backlinks") {
      backlinkRequestRef.current += 1;
      cancelDeferredTask(backlinkWarmupHandleRef.current);
      backlinkWarmupHandleRef.current = null;
      backlinkReadAbortRef.current?.abort();
    }
  }

  function isDependencyContextCurrent() {
    return dependencyLoadContextRef.current === dependencyLoadContext
      && activeProjectIdRef.current === activeProjectId
      && selectedPathRef.current === selectedPath;
  }

  async function loadBacklinkGridData(scheduledRequest = backlinkRequestRef.current) {
    // A delayed callback must not abort or publish over a newer task.
    if (!isDependencyContextCurrent() || scheduledRequest !== backlinkRequestRef.current || !selectedPath || !model) return;
    invalidateDependencyLoads("backlinks");
    const requestId = backlinkRequestRef.current;
    const controller = new AbortController();
    backlinkReadAbortRef.current = controller;
    const isCurrent = () => isDependencyContextCurrent() && requestId === backlinkRequestRef.current && !controller.signal.aborted;
    const perfState = detailReorderPerfRef.current;
    const perfGeneration = perfState.generation;
    if (perfState.active && perfState.awaitingBacklinks) markPerf("detail-reorder:before-backlinks");
    try {
      setDependencyLoadState(current => ({ ...current, backlinks: getBacklinkColumnsForView({ targetFile: selectedPath, targetCollection: collectionPath, viewConfig }).length ? "loading" : "" }));
      const rows = getRows(model, collectionPath) as DataRecord[];
      const { backlinkColumns, backlinkValuesByRowId, errors } = await buildBacklinkLookupState({
        targetFile: selectedPath, targetCollection: collectionPath, rows, viewConfig, activeModel: model,
        loadDocument: (path) => loadLookupDocument(path, controller.signal),
      });
      if (!isCurrent()) return;
      setBacklinkColumns(backlinkColumns as BacklinkGridColumn[]);
      setBacklinkValuesByRowIdState(backlinkValuesByRowId);
      setDependencyLoadState(current => ({ ...current, backlinks: errors.length ? "反向关联部分加载失败：" + errors.map(item => item.message).join("；") : "" }));
    } catch (error) {
      if (isCurrent()) setDependencyLoadState(current => ({ ...current, backlinks: "反向关联加载失败：" + (error instanceof Error ? error.message : String(error)) }));
    } finally {
      if (isCurrent() && detailReorderPerfRef.current.generation === perfGeneration) finalizeDetailReorderAsyncSegment("backlinks");
    }
  }

  useEffect(()=>{
    function open(event:Event) {
      const {config,id}=(event as CustomEvent).detail;
      void handleOpenRelationTarget(config,id);
    }
    window.addEventListener('open-inline-reference',open);
    return ()=>window.removeEventListener('open-inline-reference',open);
  },[selectedPath,model,activeProjectId]);

  async function handleOpenRelationTarget(config: RelationConfig, value: string | number) {
    try {
      const target = await resolveRelationTargetSelection({
        relationConfig: config,
        targetValue: value,
        activeFilePath: selectedPath,
        activeModel: model,
        loadDocument: (path) => loadDocument(path, activeProjectId),
      });
      if (!target) {
        setStatus(`引用缺失：${String(value)}`);
        return;
      }
      if (!(await flushBeforeDocumentTransition())) return;
      await openDocumentAt(target.targetFile, target.targetCollection, target.rowIndex, true, activeProjectId, target.rowId ?? undefined);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  async function handleOpenBacklink(backlink: RelationBacklink) {
    if (!(await flushBeforeDocumentTransition())) return;
    await openDocumentAt(backlink.sourceFile, backlink.sourceCollection, backlink.rowIndex, true, activeProjectId, backlink.rowId ?? undefined);
  }

  async function loadRelationIndexes(config: ViewConfig, scheduledRequest = relationIndexRequestRef.current) {
    if (!isDependencyContextCurrent() || scheduledRequest !== relationIndexRequestRef.current || !selectedPath || !model) return;
    invalidateDependencyLoads("relations");
    const requestId = relationIndexRequestRef.current;
    const controller = new AbortController();
    relationReadAbortRef.current = controller;
    const isCurrent = () => isDependencyContextCurrent() && requestId === relationIndexRequestRef.current && !controller.signal.aborted;
    try {
      setDependencyLoadState(current => ({ ...current, relations: Object.keys(config.relations ?? {}).some(key => key.startsWith(`${selectedPath}:${collectionPath}:`)) ? "loading" : "" }));
      const resultScope = relationLookupScope(activeProjectId, selectedPath, collectionPath, config.relations);
      const { relationIndexes: indexes, relationOptions: optionsByKey, errors } = await buildRelationLookupState({
        relations: config.relations, activeFilePath: selectedPath, activeModel: model,
        sourceFilePath: selectedPath, sourceCollectionPath: collectionPath,
        loadDocument: (path: string) => loadLookupDocument(path, controller.signal),
      });
      if (!isCurrent()) return;
      setLoadedRelationScope(resultScope);
      setRelationIndexes(current => reuseEquivalentRelationIndexes(current, indexes));
      setRelationOptions(optionsByKey);
      setDependencyLoadState(current => ({ ...current, relations: errors.length ? "关联候选部分加载失败：" + errors.map(item => item.message).join("；") : "" }));
    } catch (error) {
      if (isCurrent()) setDependencyLoadState(current => ({ ...current, relations: "关联候选加载失败：" + (error instanceof Error ? error.message : String(error)) }));
    }
  }

  const rows = useMemo(() => {
    const perfState = detailReorderPerfRef.current;
    if (perfState.active && perfState.awaitingRows) {
      markPerf("detail-reorder:before-rows");
    }
    const nextRows = model ? (getRows(model, collectionPath) as DataRecord[]) : [];
    if (perfState.active && perfState.awaitingRows) {
      markPerf("detail-reorder:after-rows");
      measurePerf("detail-reorder:rows", "detail-reorder:before-rows", "detail-reorder:after-rows");
      perfState.awaitingRows = false;
    }
    return nextRows;
  }, [model, collectionPath, dataRevision]);
  const inlineTemplates = useInlineTemplateDefinitions(activeProjectId, selectedPath, collectionPath,inlineTemplateSource);
  const primaryKeyCandidateAnalyses = useMemo<Record<string, PrimaryKeyCandidateAnalysis>>(() => {
    if (!model || !selectedPath) return {};
    return Object.fromEntries(model.collections.map((collection) => {
      const key = buildCollectionKey(selectedPath, collection.path);
      return [
        collection.path,
        analyzePrimaryKeyCandidates({
          model,
          collectionPath: collection.path,
          configuredPrimaryKey: viewConfig.primaryKeys[key] ?? null,
        }),
      ];
    })) as Record<string, PrimaryKeyCandidateAnalysis>;
  }, [model, selectedPath, viewConfig.primaryKeys]);
  const candidateCollections = useMemo(
    () => Object.entries(primaryKeyCandidateAnalyses)
      .filter(([, analysis]) => analysis.status === "candidate-detected")
      .map(([path]) => path),
    [primaryKeyCandidateAnalyses],
  );
  const emptyPrimaryKeyCandidateAnalysis: PrimaryKeyCandidateAnalysis = { status: "unconfigured", candidates: [], filtered: [] };
  const activePrimaryKeyCandidateAnalysis = primaryKeyCandidateAnalyses[collectionPath] ?? emptyPrimaryKeyCandidateAnalysis;
  const activePrimaryKeyCandidates = activePrimaryKeyCandidateAnalysis.status === "candidate-detected"
    ? activePrimaryKeyCandidateAnalysis.candidates
    : [];
  const activePrimaryKeyCandidateWarnings = useMemo(() => {
    if (!selectedPath || !activePrimaryKeyCandidates.length) return [];
    const warnings: string[] = [];
    const incomingRelations = Object.entries(viewConfig.relations).filter(([, config]) => (
      config.targetFile === selectedPath && config.targetCollection === collectionPath
    ));
    if (incomingRelations.length) {
      warnings.push(`当前已有 ${incomingRelations.length} 条显式关联指向这个集合，错误主键会影响现有关联校验。`);
    }
    if (model?.rootCollectionKind === "record-map" && collectionPath === "$") {
      warnings.push("当前集合使用 record-map 键结构，不能按普通字段主键方式确认。");
    }
    return warnings;
  }, [selectedPath, activePrimaryKeyCandidates, viewConfig.relations, collectionPath, model]);
  const showPrimaryKeyCandidateBanner = Boolean(
    selectedCollectionKey
      && activePrimaryKeyCandidates.length
      && !dismissedCandidateKeys.includes(selectedCollectionKey),
  );
  const draftSource = selectedViewProfileName ? selectedViewProfile : localSharedViewDrafts;
  const projectPageContext = useMemo(
    () => readProjectPageContext(readPageContextState(window.localStorage), activeProjectId),
    [activeProjectId, activeCollectionKey, sharedViewsConfig, draftSource],
  );
  const pendingPreferredViewId = useMemo(() => {
    const pending = pendingSharedViewUrlLocationRef.current;
    if (!pending || !activeProjectId || !selectedPath) return null;
    if (pending.projectId && pending.projectId !== activeProjectId) return null;
    if (pending.path && pending.path !== selectedPath) return null;
    if ((pending.collectionPath ?? "$") !== collectionPath) return null;
    return pending.viewId ?? null;
  }, [activeProjectId, selectedPath, collectionPath]);
  const resolvedCollectionViews = useMemo<ResolvedCollectionViewsState>(
    () => activeCollectionKey
      ? resolveSharedViewStructure({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        draftState: draftSource,
        pageContext: projectPageContext,
        preferredViewId: pendingPreferredViewId,
      }) as ResolvedCollectionViewsState
      : {
        topLevelItems: [],
        flattenedViews: [],
        activeView: null,
        activeViewId: null,
        activeGroupId: null,
        expandedGroupId: null,
        viewsById: {},
        parentGroupIdByViewId: {},
        lastActiveViewIdByGroupId: {},
      },
    [activeCollectionKey, sharedViewsConfig, draftSource, projectPageContext, pendingPreferredViewId],
  );
  const collectionSharedViews = useMemo(
    () => activeCollectionKey ? resolvedCollectionViews.flattenedViews : [],
    [resolvedCollectionViews, activeCollectionKey],
  );
  const orderedCollectionViews = useMemo(
    () => collectionSharedViews,
    [collectionSharedViews],
  );
  const activeSharedView = useMemo(
    () => resolvedCollectionViews.activeView,
    [resolvedCollectionViews],
  );
  const activeView = useMemo(
    () => activeCollectionKey && activeSharedView
      ? mergeSharedViewWithDraft(activeSharedView, draftSource.viewDrafts?.[activeCollectionKey]?.[activeSharedView.id]) as CollectionView
      : null,
    [activeCollectionKey, activeSharedView, draftSource],
  );
  const activeViewContextKey = useMemo(
    () => buildViewContextKey(selectedPath, collectionPath, activeSharedView?.id ?? null),
    [selectedPath, collectionPath, activeSharedView?.id],
  );
  useEffect(() => {
    if (!activeViewContextKey) {
      setToolbarQueryOverride(null);
      return;
    }
    const persistedQuery = Object.hasOwn(projectPageContext.queryByView, activeViewContextKey)
      ? projectPageContext.queryByView[activeViewContextKey]
      : null;
    setToolbarQueryOverride(persistedQuery);
  }, [activeViewContextKey, projectPageContext.queryByView]);
  const previousVisibleRowViewsRef = useRef<TableRowView[] | null>(null);
  const previousViewResultRef = useRef<ViewResult | null>(null);
  const previousViewEngineRowsRef = useRef<ViewEngineRow[] | null>(null);
  const stableActiveViewRenderStateRef = useRef<{ query: string; filters: FilterGroup; sorts: SortRule[] } | null>(null);
  const activeToolbarQuery = toolbarQueryOverride ?? (activeView?.query ?? "");
  const activeViewLayoutId = activeSharedView?.id ?? null;
  useEffect(() => {
    const pending = pendingSharedViewUrlLocationRef.current;
    if (!pending || !activeProjectId || !selectedPath) return;
    if (pending.projectId && pending.projectId !== activeProjectId) return;
    if (pending.path && pending.path !== selectedPath && !sharedViewUrlResolutionRef.current.invalidPath) return;
    if (pending.viewId) {
      if ((pending.collectionPath ?? "$") !== collectionPath && !sharedViewUrlResolutionRef.current.invalidCollectionPath) return;
      if (sharedViewUrlResolutionRef.current.invalidPath || sharedViewUrlResolutionRef.current.invalidCollectionPath) {
        finalizePendingSharedViewUrlResolution({ rewriteToCurrent: true, resolvedViewId: activeViewLayoutId });
        return;
      }
      if (!activeCollectionKey) return;
      if (resolvedCollectionViews.viewsById[pending.viewId]) {
        const parentGroupId = resolvedCollectionViews.parentGroupIdByViewId?.[pending.viewId] ?? null;
        const currentDraftState = currentSharedViewDraftState();
        if (currentDraftState.lastActiveViews?.[activeCollectionKey] !== pending.viewId) {
          updateSharedViewDraftState({
            lastActiveViews: { ...currentDraftState.lastActiveViews, [activeCollectionKey]: pending.viewId },
            viewDrafts: { ...currentDraftState.viewDrafts },
            viewOrderDrafts: { ...currentDraftState.viewOrderDrafts },
            structureDrafts: { ...currentDraftState.structureDrafts },
          });
        }
        updatePageContextViewGrouping(window.localStorage, activeProjectId, {
          expandedGroupId: parentGroupId,
          lastActiveViewIdByGroupId: parentGroupId
            ? { ...projectPageContext.lastActiveViewIdByGroupId, [parentGroupId]: pending.viewId }
            : { ...projectPageContext.lastActiveViewIdByGroupId },
        });
        finalizePendingSharedViewUrlResolution({ resolvedViewId: pending.viewId });
        return;
      }
      sharedViewUrlResolutionRef.current.invalidViewId = true;
    }
    finalizePendingSharedViewUrlResolution({ rewriteToCurrent: true, resolvedViewId: activeViewLayoutId });
  }, [activeProjectId, activeCollectionKey, activeViewLayoutId, collectionPath, projectPageContext.lastActiveViewIdByGroupId, resolvedCollectionViews.parentGroupIdByViewId, resolvedCollectionViews.viewsById, selectedPath]);
  const activeViewHasFilters = Boolean(
    (activeView?.filters?.topLevelRules?.length ?? 0) > 0
    || activeView?.filters?.advancedRoot,
  );
  const activeViewSort = activeView?.sorts?.[0] ?? null;
  const activeViewRenderState = useMemo(() => {
    const nextState = {
      query: activeToolbarQuery,
      filters: activeView?.filters ?? emptyFilterGroup,
      sorts: activeView?.sorts ?? emptySortRules,
    };
    const previous = stableActiveViewRenderStateRef.current;
    if (
      previous
      && previous.query === nextState.query
      && sameViewFilters(previous.filters, nextState.filters)
      && sameSortRules(previous.sorts, nextState.sorts)
    ) {
      return previous;
    }
    stableActiveViewRenderStateRef.current = nextState;
    return nextState;
  }, [activeToolbarQuery, activeView?.filters, activeView?.sorts]);
  const canReorderRows = useMemo(() => resolveCanReorderRowsTyped({
    model,
    collectionPath,
    query: activeViewRenderState.query,
    filters: activeViewRenderState.filters,
    sorts: activeViewRenderState.sorts,
    commandSaving,
    closing,
    rebuilding,
    restarting,
  }), [
    model,
    collectionPath,
    activeViewRenderState,
    commandSaving,
    closing,
    rebuilding,
    restarting,
  ]);
  const dirtyViewIds = useMemo(() => {
    if (!activeCollectionKey) return new Set<string>();
    return new Set(Object.keys(draftSource.viewDrafts?.[activeCollectionKey] ?? {}));
  }, [draftSource, activeCollectionKey]);
  const activeViewDirty = Boolean(
    activeCollectionKey
    && activeSharedView
    && draftSource.viewDrafts?.[activeCollectionKey]?.[activeSharedView.id],
  );
  const viewOrderDirty = Boolean(
    activeCollectionKey
    && (
      draftSource.viewOrderDrafts?.[activeCollectionKey]?.length
      || draftSource.structureDrafts?.[activeCollectionKey]?.items?.length
    ),
  );
  const pageScrollWriter = useMemo(() => createPageContextScrollWriter(window.localStorage), []);
  useEffect(() => () => pageScrollWriter.flush(), [pageScrollWriter, activeProjectId, selectedPath, collectionPath, activeViewLayoutId]);
  useEffect(() => {
    const flush = () => pageScrollWriter.flush();
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); flush(); };
  }, [pageScrollWriter]);
  const handleTableScrollPositionChange = useCallback((position: { scrollTop: number; scrollLeft: number }) => {
    if (!activeProjectId || !selectedPath || !activeViewLayoutId) return;
    pageScrollWriter.queue(activeProjectId, {
      path: selectedPath,
      collectionPath,
      viewId: activeViewLayoutId,
      scrollTop: position.scrollTop,
      scrollLeft: position.scrollLeft,
    });
  }, [pageScrollWriter, activeProjectId, selectedPath, collectionPath, activeViewLayoutId]);
  const documentStore = useMemo(() => {
    if (!model) {
      documentStoreRef.current = null;
      prebuiltDocumentStoreRef.current = null;
      return null;
    }
    const prebuiltStore = prebuiltDocumentStoreRef.current;
    if (
      prebuiltStore &&
      prebuiltStore.documentId === (selectedPath ?? "document") &&
      prebuiltStore.model === model
    ) {
      documentStoreRef.current = prebuiltStore.store;
      prebuiltDocumentStoreRef.current = null;
      return prebuiltStore.store;
    }
    const nextStore = buildDocumentStoreTyped({
      documentId: selectedPath ?? "document",
      model,
      previousStore: documentStoreRef.current ?? undefined,
    });
    documentStoreRef.current = nextStore;
    return nextStore;
  }, [model, selectedPath, dataRevision]);
  const collectionStore = useMemo<CollectionStore | null>(
    () => documentStore?.collections.get(collectionPath) ?? null,
    [documentStore, collectionPath],
  );
  useEffect(() => {
    if (!activeProjectId || loadedProjectIdRef.current !== activeProjectId || !selectedPath || !model) {
      setScrollRestoreKey(null);
      setInitialScrollPosition(null);
      return;
    }
    updatePageContextSelection(window.localStorage, activeProjectId, {
      selectedPath,
      collectionPath,
    });
    const nextPageContextState = readPageContextState(window.localStorage);
    if (!activeViewLayoutId) {
      setScrollRestoreKey(null);
      setInitialScrollPosition(null);
      return;
    }
    const nextScrollRestoreKey = buildScrollContextKey(selectedPath, collectionPath, activeViewLayoutId);
    if (!nextScrollRestoreKey) {
      setScrollRestoreKey(null);
      setInitialScrollPosition(null);
      return;
    }
    const nextProjectPageContext = readProjectPageContext(nextPageContextState, activeProjectId);
    setScrollRestoreKey(nextScrollRestoreKey);
    setInitialScrollPosition(nextProjectPageContext.scrollByView[nextScrollRestoreKey] ?? null);
  }, [activeProjectId, selectedPath, collectionPath, model, activeViewLayoutId]);
  const collectionFields = collectionStore?.fields;
  const fieldConfig = useMemo(
    () => {
      const perfState = detailReorderPerfRef.current;
      if (perfState.active && perfState.awaitingFieldConfig) {
        markPerf("detail-reorder:before-build-field-config");
      }
      const nextFieldConfig = buildFieldConfig(
        selectedPath,
        collectionPath,
        activeViewLayoutId,
        model,
        viewConfig,
        selectedViewProfileName ? "profile" : "local",
        selectedViewProfileName ? selectedViewProfile : null,
        backlinkColumns.map((column) => column.fieldName),
        collectionFields,
      );
      if (perfState.active && perfState.awaitingFieldConfig) {
        markPerf("detail-reorder:after-build-field-config");
        measurePerf("detail-reorder:build-field-config", "detail-reorder:before-build-field-config", "detail-reorder:after-build-field-config");
        perfState.awaitingFieldConfig = false;
      }
      return nextFieldConfig;
    },
    [selectedPath, collectionPath, activeViewLayoutId, model, viewConfig, selectedViewProfile, selectedViewProfileName, layoutRevision, backlinkColumns, collectionFields],
  );
  const stableTableFieldConfigRef = useRef<TableFieldConfig | null>(null);
  const tableFieldConfig = useMemo<TableFieldConfig>(() => {
    const nextConfig = {
      displayTypes: fieldConfig.displayTypes,
      hidden: fieldConfig.hidden,
      wrapped: fieldConfig.wrapped,
      widths: fieldConfig.widths,
      order: fieldConfig.order,
    };
    const previous = stableTableFieldConfigRef.current;
    if (
      previous
      && sameRecord(previous.displayTypes, nextConfig.displayTypes)
      && sameSet(previous.hidden, nextConfig.hidden)
      && sameSet(previous.wrapped, nextConfig.wrapped)
      && sameRecord(previous.widths, nextConfig.widths)
      && sameStringArray(previous.order, nextConfig.order)
    ) {
      return previous;
    }
    stableTableFieldConfigRef.current = nextConfig;
    return nextConfig;
  }, [fieldConfig.displayTypes, fieldConfig.hidden, fieldConfig.wrapped, fieldConfig.widths, fieldConfig.order]);
  // Layout/profile replacements are not changes to validation rules or types.
  const validationTypesKey = useMemo(() => JSON.stringify(tableFieldConfig.displayTypes), [tableFieldConfig.displayTypes]);
  const validationRulesKey = useMemo(() => JSON.stringify([viewConfig.primaryKeys, viewConfig.relations]), [viewConfig.primaryKeys, viewConfig.relations]);
  const validationFieldConfig = useMemo(
    () => ({
      displayTypes: tableFieldConfig.displayTypes,
      isCompatible,
    }),
    [validationTypesKey],
  );
  const draftPolicy = model?.draftPolicies?.[collectionPath];
  const [draftFilter,setDraftFilter]=useState("all");
  const insertion = useRef<ReturnType<typeof rememberDraftInsertion>>(null);
  useEffect(()=>{ insertion.current=null; setDraftFilter("all"); },[selectedPath,collectionPath,model]);
  function trackInsertion(document: DocumentModel, start: number, count=1) {
    insertion.current=rememberDraftInsertion(document,collectionPath,start,count);
    if(insertion.current) setDraftFilter(current=>current==="published"?"all":current);
  }
  const validationRuleConfig = useMemo(
    () => ({
      primaryKeys: viewConfig.primaryKeys,
      relations: viewConfig.relations,
      draftPolicy,
    }),
    [validationRulesKey,draftPolicy],
  );
  const activeValidationPrimaryKeyField = useMemo(
    () => selectedPath ? (validationRuleConfig.primaryKeys[buildCollectionKey(selectedPath, collectionPath)] ?? null) : null,
    [selectedPath, collectionPath, validationRuleConfig],
  );
  function resolveValidationInvalidation(fieldName: string, rowId: string | null, rowIndex: number | null) {
    if (fieldName === activeValidationPrimaryKeyField) {
      return { type: "field" as const, fieldName };
    }
    return { type: "row-field" as const, rowId, rowIndex, fieldName };
  }
  const generatedFields = useGeneratedFields(activeProjectId, model ? selectedPath : null, collectionPath, model?.documentEtag, dataDirty);
  const projectionContext = useMemo(() => ({ sourcePath: selectedPath, collectionPath, generated: generatedFields, dirty: dataDirty, declarationPending: Boolean(activeProjectId && selectedPath && !generatedFields) }), [activeProjectId, selectedPath, collectionPath, generatedFields, dataDirty]);
  const generatedDisplayTypes = useMemo(() => Object.fromEntries((generatedFields?.fields ?? []).map((field) => [field.name, "Checkbox"])) as Record<string, FieldDisplayType>, [generatedFields]);
  const allFields = useMemo(
    () => model ? discoverProjectedFields(
      getOrderedFields(model, collectionPath, tableFieldConfig.order, [...backlinkColumns.map((column) => column.fieldName), ...(generatedFields?.fields ?? []).map((field) => field.name)], collectionFields),
      projectionContext,
    ) : [],
    [model, selectedPath, collectionPath, tableFieldConfig.order, backlinkColumns, projectionContext, collectionFields],
  );
  const projectedRows = useMemo(
    () => generatedFields?.fields.length ? rows.map((row) => projectDerivedFields(row, projectionContext)) : rows,
    [rows, selectedPath, collectionPath, projectionContext],
  );
  const fieldViewConfigs = useMemo(
    () => model ? buildFieldViewConfigs(selectedPath, collectionPath, model, viewConfig, collectionFields) : {},
    [selectedPath, collectionPath, model, viewConfig, collectionFields],
  );
  const viewFilterFieldTypes = useMemo(
    () => Object.fromEntries(allFields.map((field) => [
      field,
      generatedDisplayTypes[field] ?? (selectedPath && viewConfig.relations[buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [field] })]
        ? "Relation"
        : inferViewFilterFieldType(field, projectedRows, tableFieldConfig.displayTypes)),
    ])) as Record<string, FieldDisplayType>,
    [allFields, projectedRows, tableFieldConfig.displayTypes, selectedPath, collectionPath, viewConfig.relations],
  );
  const viewFilterOptions = useMemo(
    () => {
      const options: Record<string, MultiSelectOptionView[]> = {};
      if (!selectedPath) return options;
      for (const field of allFields) {
        const relationKey = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [field] });
        if (viewConfig.relations[relationKey]) {
          options[field] = (relationOptions[relationKey] ?? []).map((option) => ({
            value: option.value,
            label: option.label,
            color: null,
          }));
          continue;
        }
        const fieldType = viewFilterFieldTypes[field];
        if (fieldType === "Multi-select" || fieldType === "Select") {
          options[field] = buildValueFilterOptions(field, projectedRows, fieldViewConfigs[field], fieldType);
        }
      }
      return options;
    },
    [allFields, selectedPath, collectionPath, viewConfig.relations, relationOptions, viewFilterFieldTypes, projectedRows, fieldViewConfigs],
  );
  const viewSortOptionOrders = useMemo(
    () => Object.fromEntries(
      Object.entries(viewFilterOptions).map(([field, options]) => [field, options.map((option) => String(option.value))]),
    ) as Record<string, string[]>,
    [viewFilterOptions],
  );
  const viewEngineRows = useMemo<ViewEngineRow[]>(() => {
    return buildStableViewEngineRows(collectionStore, previousViewEngineRowsRef.current);
  }, [collectionStore]);
  useEffect(() => {
    previousViewEngineRowsRef.current = viewEngineRows;
  }, [viewEngineRows]);
  const viewResult = useMemo(() => {
    const perfState = detailReorderPerfRef.current;
    if (perfState.active && perfState.awaitingViewRows) {
      markPerf("detail-reorder:before-view-rows");
    }
    const candidates=draftPolicy && draftFilter!=="all"
      ? viewEngineRows.filter(entry=>(entry.row[draftPolicy.flag]===true)===(draftFilter==="draft"))
      : viewEngineRows;
    const {query, filters, sorts} = activeViewRenderState;
    const needsReadableText = inlineTemplates.length && (query || filters.topLevelRules?.length !== 0 || filters.advancedRoot || sorts.length);
    const nextViewResult = runViewTyped({
      rows: needsReadableText ? candidates.map(entry=>({...entry,row:projectTemplateSearchRow(entry.row,inlineTemplates)})) : candidates,
      query: activeViewRenderState.query,
      candidateRowIds: null,
      filters: activeViewRenderState.filters,
      sorts: activeViewRenderState.sorts,
      fieldTypes: viewFilterFieldTypes,
      optionOrdersByField: viewSortOptionOrders,
      derivedFieldProjection: projectionContext,
    });
    if (perfState.active && perfState.awaitingViewRows) {
      markPerf("detail-reorder:after-view-rows");
      measurePerf("detail-reorder:view-rows", "detail-reorder:before-view-rows", "detail-reorder:after-view-rows");
      perfState.awaitingViewRows = false;
    }
    return stabilizeViewResult(previousViewResultRef.current, nextViewResult);
  }, [draftPolicy,draftFilter,viewEngineRows, activeViewRenderState, viewFilterFieldTypes, viewSortOptionOrders, projectionContext,inlineTemplates]);
  useEffect(() => {
    previousViewResultRef.current = viewResult;
  }, [viewResult]);
  const visibleRowIds = viewResult.visibleRowIds;
  const detailSelectionState = useMemo(() => buildDetailSelectionState({
    collectionStore,
    visibleRowIds,
    selectedRowId: selectedRowIdState,
    selectedRowIndex,
    previousVisibleRowViews: previousVisibleRowViewsRef.current,
  }), [collectionStore, visibleRowIds, selectedRowIdState, selectedRowIndex]);
  const {
    visibleRowViews,
    selectedRow,
    resolvedRowId: selectedRowId,
    resolvedSourceRowIndex: selectedSourceRowIndex,
    selectedVisibleRowPosition,
    previousRowTarget: previousVisibleRowTarget,
    nextRowTarget: nextVisibleRowTarget,
  } = detailSelectionState;
  const projectedVisibleRowViews = useMemo(
    () => !generatedFields?.fields.length ? visibleRowViews : visibleRowViews.map((view) => ({
      ...view,
      row: projectDerivedFields(view.row, projectionContext),
    })),
    [visibleRowViews, selectedPath, collectionPath, projectionContext],
  );
  const selectedDocumentFields = useMemo(() => {
    return buildSelectedDocumentFields({
      sourcePath: selectedPath,
      collectionPath,
      row: selectedRow,
      primaryKeyField: activeValidationPrimaryKeyField,
      displayTypes: fieldConfig.displayTypes,
      documentFieldConfigs: viewConfig.documentFields,
      documentRoot: selectedPath ? viewConfig.documentFiles[selectedPath]?.docRoot ?? null : null,
      documentIndexEntries: documentIndex.entries,
    }) as Array<{
      fieldName: string;
      key: string;
      documentId: string;
      label: string;
      indexEntry: DocumentIndexResponse["entries"][string] | null;
    }>;
  }, [selectedPath, selectedRow, activeValidationPrimaryKeyField, fieldConfig.displayTypes, collectionPath, viewConfig.documentFields, viewConfig.documentFiles, documentIndex.entries]);
  const activeDocumentField = useMemo(
    () => findPreferredActiveDocumentField({
      selectedDocumentFields,
      activeFieldName: activeDocumentFieldName,
      preferLinkedField: detailDocumentPanelOpen,
    }) as {
      fieldName: string;
      key: string;
      documentId: string;
      label: string;
      indexEntry: DocumentIndexResponse["entries"][string] | null;
    } | null,
    [selectedDocumentFields, activeDocumentFieldName, detailDocumentPanelOpen],
  );
  useEffect(() => {
    setActiveDocumentFieldName(activeDocumentField?.fieldName ?? null);
  }, [activeDocumentField]);
  const detailDocumentPanelVisible = useMemo(() => shouldOpenDetailDocumentPanel({
    detailOpen,
    panelPreferenceOpen: detailDocumentPanelOpen,
    selectedDocumentFields,
  }), [detailOpen, detailDocumentPanelOpen, selectedDocumentFields]);
  const activeDocumentId = activeDocumentField?.documentId ?? null;
  useEffect(() => {
    if (!selectedPath || !activeDocumentId) {
      setDocumentContent(null);
      setDocumentContentLoading(false);
      setDocumentContentError(null);
      return;
    }
    let cancelled = false;
    setDocumentContentLoading(true);
    setDocumentContentError(null);
    loadDocumentContent(selectedPath, activeDocumentId, activeProjectId, { refresh: true })
      .then((response) => {
        if (cancelled) return;
        setDocumentContent(response);
      })
      .catch((error) => {
        if (cancelled) return;
        setDocumentContent(null);
        setDocumentContentError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (cancelled) return;
        setDocumentContentLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedPath, activeDocumentId, activeProjectId]);
  useEffect(() => {
    previousVisibleRowViewsRef.current = visibleRowViews;
  }, [visibleRowViews]);
  useEffect(() => {
    selectedRowIdRef.current = selectedRowId;
    selectedSourceRowIndexRef.current = selectedSourceRowIndex;
  }, [selectedRowId, selectedSourceRowIndex]);
  useEffect(() => {
    const nextSelection = resolveDetailSelectionSync({
      collectionStore,
      selectedRowId: selectedRowIdState,
      selectedRowIndex,
    });
    if (!nextSelection) return;
    if (nextSelection.nextRowIndex !== selectedRowIndex) setSelectedRowIndex(nextSelection.nextRowIndex);
    if (nextSelection.nextRowId !== selectedRowIdState) setSelectedRowIdState(nextSelection.nextRowId);
  }, [collectionStore, selectedRowIdState, selectedRowIndex]);
  const hiddenFields = useMemo(() => allFields.filter((field) => tableFieldConfig.hidden.has(field)), [allFields, tableFieldConfig.hidden]);
  const hiddenFieldLabels = useMemo(
    () => Object.fromEntries(hiddenFields.map((field) => [field, fieldViewConfigs[field]?.presentation?.label ?? field])),
    [fieldViewConfigs, hiddenFields],
  );
  const configuredTitleField = useMemo(
    () => selectedPath ? (viewConfig.titleFields[buildCollectionKey(selectedPath, collectionPath)] ?? null) : null,
    [selectedPath, collectionPath, viewConfig.titleFields],
  );
  const titleField = useMemo(
    () => model ? findTitleField(collectionFields?.main ?? getMainColumns(model, collectionPath), rows, configuredTitleField) : null,
    [model, collectionPath, rows, configuredTitleField, collectionFields],
  );
  useEffect(() => {
    titleFieldRef.current = titleField;
  }, [titleField]);
  // Row projections can be recreated by an unrelated text edit. Use the
  // actual selection and label; key/document changes advance dependencyRevision.
  const maintenanceTitle = selectedRow
    ? getRecordTitle(selectedRow, titleField ? [titleField] : [], selectedSourceRowIndex ?? null)
    : null;
  useEffect(() => {
    void loadMaintenanceInfo();
  }, [dependencyLoadContext, selectedRowId, selectedSourceRowIndex, viewConfig.documentFields, maintenanceTitle]);
  const relationConfigKey = useMemo(
    () => selectedPath && relationConfigField
      ? buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [relationConfigField] })
      : null,
    [selectedPath, collectionPath, relationConfigField],
  );
  const relationConfigForDialog = relationConfigKey ? (viewConfig.relations[relationConfigKey] ?? null) : null;
  const documentConfigKey = useMemo(
    () => selectedPath && documentConfigField
      ? buildDocumentFieldKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [documentConfigField] })
      : null,
    [selectedPath, collectionPath, documentConfigField],
  );
  const documentFieldConfigEnabled = documentConfigKey ? viewConfig.documentFields[documentConfigKey]?.enabled === true : false;
  const documentResolvedCount = useMemo(
    () => Object.values(documentIndex.entries).filter((entry) => entry?.status === "resolved").length,
    [documentIndex.entries],
  );
  const documentConflictCount = useMemo(
    () => Object.values(documentIndex.entries).filter((entry) => entry?.status === "conflict").length,
    [documentIndex.entries],
  );
  const configuredDocumentFields = useMemo(
    () => selectedPath
      ? Object.entries(viewConfig.documentFields)
        .filter(([, config]) => config?.enabled === true)
        .map(([key]) => parseDocumentFieldKey(key))
        .filter((parsed): parsed is NonNullable<ReturnType<typeof parseDocumentFieldKey>> => Boolean(parsed))
        .filter((parsed) => parsed.sourceFile === selectedPath && parsed.sourceCollection === collectionPath && parsed.fieldPath.length === 1)
        .map((parsed) => parsed.fieldPath[0]!)
      : [],
    [selectedPath, collectionPath, viewConfig.documentFields],
  );
  const documentFieldOptions = useMemo(
    () => Object.entries(fieldConfig.displayTypes)
      .filter(([, displayType]) => displayType === "Document")
      .map(([fieldName]) => ({
        fieldName,
        label: fieldViewConfigs[fieldName]?.presentation?.label ?? fieldName,
        enabled: configuredDocumentFields.includes(fieldName),
      })),
    [fieldConfig.displayTypes, configuredDocumentFields, fieldViewConfigs],
  );
  const validationSnapshot = useMemo(
    () => {
      const perfState = detailReorderPerfRef.current;
      if (perfState.active && perfState.awaitingIssues) {
        markPerf("detail-reorder:before-build-issues");
      }
      const previousValidationState = validationSnapshotRef.current;
      const nextValidationSnapshot = model && selectedPath
        ? (
          previousValidationState
          && previousValidationState.fieldConfig === validationFieldConfig
          && previousValidationState.ruleConfig === validationRuleConfig
          && previousValidationState.relationIndexes === relationIndexes
          && previousValidationState.sourcePath === selectedPath
          && previousValidationState.collectionPath === collectionPath
          && validationInvalidationRef.current.type !== "full"
            ? (
              (
                validationInvalidationRef.current.type === "row-field"
                  ? patchValidationSnapshotForRowField({
                    previousSnapshot: previousValidationState.snapshot,
                    invalidation: validationInvalidationRef.current,
                    rows,
                    collectionStore,
                    fieldConfig: validationFieldConfig,
                    relationIndexes,
                    validationConfig: validationRuleConfig,
                    sourcePath: selectedPath,
                    collectionPath,
                  })
                  : validationInvalidationRef.current.type === "field"
                    ? patchValidationSnapshotForField({
                      previousSnapshot: previousValidationState.snapshot,
                      invalidation: validationInvalidationRef.current,
                      rows,
                      collectionStore,
                      fieldConfig: validationFieldConfig,
                      relationIndexes,
                      validationConfig: validationRuleConfig,
                      sourcePath: selectedPath,
                      collectionPath,
                    })
                    : null
              ) ?? (
                previousValidationState.relationIndexes
                && previousValidationState.relationIndexes !== relationIndexes
                ? patchValidationSnapshotForChangedRelationFields({
                  previousSnapshot: previousValidationState.snapshot,
                  previousRelationIndexes: previousValidationState.relationIndexes,
                  nextRelationIndexes: relationIndexes,
                  sourcePath: selectedPath,
                  collectionPath,
                  rows,
                  collectionStore,
                  fieldConfig: validationFieldConfig,
                  validationConfig: validationRuleConfig,
                })
                : null
              ) ?? buildValidationSnapshot({
                rows,
                collectionStore,
                fieldConfig: validationFieldConfig,
                relationIndexes,
                validationConfig: validationRuleConfig,
                sourcePath: selectedPath,
                collectionPath,
              })
            )
            : buildValidationSnapshot({
              rows,
              collectionStore,
              fieldConfig: validationFieldConfig,
              relationIndexes,
              validationConfig: validationRuleConfig,
              sourcePath: selectedPath,
              collectionPath,
            })
        )
        : {
          byRowId: Object.create(null),
          byRowIndex: Object.create(null),
          collectionIssues: Object.create(null),
        };
      validationSnapshotRef.current = {
        snapshot: nextValidationSnapshot,
        fieldConfig: validationFieldConfig,
        ruleConfig: validationRuleConfig,
        relationIndexes,
        sourcePath: selectedPath,
        collectionPath,
      };
      validationInvalidationRef.current = { type: "full" };
      if (perfState.active && perfState.awaitingIssues) {
        markPerf("detail-reorder:after-build-issues");
        measurePerf("detail-reorder:build-issues", "detail-reorder:before-build-issues", "detail-reorder:after-build-issues");
        perfState.awaitingIssues = false;
      }
      return nextValidationSnapshot;
    },
    [model, rows, collectionStore, validationFieldConfig, relationIndexes, validationRuleConfig, selectedPath, collectionPath],
  );
  const effectiveValidationSnapshot = useMemo(
    () => applyValidationIssueOverrides(validationSnapshot, validationIssueOverrides),
    [validationSnapshot, validationIssueOverrides],
  );
  const handleReorderRows = useCallback((
    sourceRowId: string,
    targetRowId: string,
    placement: "before" | "after",
  ) => {
    if (!canReorderRows || !model || !documentStore || !collectionStore) return;
    mutate(() => {
      const result = reorderRowsByRowId({
        model,
        store: documentStore,
        collectionPath,
        sourceRowId,
        targetRowId,
        placement,
      });
      const nextRowIds = [...collectionStore.rowIds];
      const identityIndex = nextRowIds.indexOf(sourceRowId);
      if (identityIndex < 0) throw new Error(`Unknown rowId: ${sourceRowId}`);
      nextRowIds.splice(identityIndex, 1);
      nextRowIds.splice(result.sourceIndex, 0, sourceRowId);
      const nextStore = buildDocumentStoreTyped({
        documentId: selectedPath ?? "document",
        model,
        previousStore: documentStore,
        collectionIdentityOverrides: new Map([[collectionPath, nextRowIds]]),
      });
      documentStoreRef.current = nextStore;
      prebuiltDocumentStoreRef.current = {
        documentId: selectedPath ?? "document",
        model,
        store: nextStore,
      };
      setSelectedSourceRow(result.sourceIndex, sourceRowId);
    });
  }, [canReorderRows, model, documentStore, collectionStore, collectionPath, selectedPath]);
  const handleDuplicateRow = useCallback((rowIndex: number, rowId: string | null) => {
    if (!model || !documentStore || !rowId) return;
    mutate(() => {
      const duplicate = duplicateRowByRowIdTyped({
        documentId: selectedPath ?? "document",
        model,
        store: documentStore,
        collectionPath,
        rowId,
        primaryKeyField: activeValidationPrimaryKeyField,
      });
      trackInsertion(model,duplicate.sourceIndex);
      setSelectedSourceRow(duplicate.sourceIndex, duplicate.rowId);
    });
  }, [model, documentStore, selectedPath, collectionPath, activeValidationPrimaryKeyField]);
  const tableSnapshot = useMemo<TableSnapshot>(() => ({
    baseFontSize: uiPreferences.baseFontSize,
    inlineTemplates,
    projectId: activeProjectId,
    documentEtag: model?.documentEtag,
    schemaModel: model!,
    collectionFields,
    readonlyFields: generatedFields?.fields.map((field) => field.name) ?? [],
    sourcePath: selectedPath,
    collectionPath,
    rowViews: projectedVisibleRowViews,
    allRows: projectedRows,
    fieldConfig: { ...tableFieldConfig, order: allFields, displayTypes: { ...tableFieldConfig.displayTypes, ...generatedDisplayTypes } },
    fieldViewConfigs,
    backlinkColumns,
    backlinkValuesByRowId: backlinkValuesByRowIdState,
    relationOptions,
    relationConfigs: viewConfig.relations,
    documentIndexEntries: documentIndex.entries,
    documentConfiguredFields: configuredDocumentFields,
    revision: tableRevision,
    sort: activeViewSort,
    validation: effectiveValidationSnapshot,
    titleField,
    primaryKeyField: activeValidationPrimaryKeyField,
    scrollRestoreKey,
    initialScrollPosition,
    textEditable: tableTextEditMode,
    canReorderRows,
    onEnableTextEditMode: enableTableTextEditMode,
    onRegisterActiveTextEditor: registerActiveTextEditor,
  }), [collectionFields, uiPreferences.baseFontSize, projectionContext, generatedDisplayTypes, allFields,
    model,
    selectedPath,
    collectionPath,
    projectedVisibleRowViews,
    inlineTemplates,
    activeProjectId,
    model?.documentEtag,
    projectedRows,
    tableFieldConfig,
    fieldViewConfigs,
    backlinkColumns,
    backlinkValuesByRowIdState,
    relationOptions,
    viewConfig.relations,
    documentIndex.entries,
    configuredDocumentFields,
    tableRevision,
    activeViewSort,
    effectiveValidationSnapshot,
    titleField,
    activeValidationPrimaryKeyField,
    scrollRestoreKey,
    initialScrollPosition,
    tableTextEditMode,
    canReorderRows,
    enableTableTextEditMode,
    registerActiveTextEditor,
  ]);
  const visibleEntryActions = useMemo(
    () => resolveVisibleEntryActions({
      profile: automationProfileState,
      bindings: automationBindingsState,
      selectedPath,
      collectionPath,
    }),
    [automationProfileState, automationBindingsState, selectedPath, collectionPath],
  );
  useEffect(() => {
    if (!detailOpen || entryActionRunningId || !activeProjectId || !selectedPath || selectedSourceRowIndex == null) return;
    let cancelled = false;
    void Promise.all(visibleEntryActions.map(async (action) => {
      const response = await loadLatestEntryActionResult({
        actionId: action.id,
        sourcePath: selectedPath,
        collectionPath,
        rowId: selectedRowId,
        sourceRowIndex: selectedSourceRowIndex,
      }, activeProjectId);
      return response.run;
    }))
      .then(async (runs) => {
        if (cancelled) return;
        const latest = runs
          .filter((run): run is EntryActionRunResult => run != null)
          .sort((left, right) => String(right.finishedAt ?? right.startedAt ?? right.createdAt ?? "").localeCompare(String(left.finishedAt ?? left.startedAt ?? left.createdAt ?? "")))[0];
        if (!latest?.actionId) return;
        const action = visibleEntryActions.find((candidate) => candidate.id === latest.actionId);
        if (!action) return;
        if (isEntryActionRunDismissed({
          actionId: action.id,
          projectId: activeProjectId,
          sourcePath: selectedPath,
          collectionPath,
          rowId: selectedRowId,
          sourceRowIndex: selectedSourceRowIndex,
        }, latest.runId)) return;
        const output = latest.outputPath
          ? (await loadEntryActionOutput(latest.runId, activeProjectId).catch(() => null))?.output ?? null
          : null;
        if (cancelled) return;
        setEntryActionStatus(buildEntryActionDetailStatus(action.id, action.label, latest, output));
        setEntryActionErrorMessage(latest.message ?? null);
      })
      .catch(() => {
        // Status recovery is best-effort and must not block opening a detail panel.
      });
    return () => { cancelled = true; };
  }, [detailOpen, entryActionRunningId, activeProjectId, selectedPath, collectionPath, selectedRowId, selectedSourceRowIndex, visibleEntryActions]);
  const initialNestedTarget = useMemo(() => {
    if (!pendingNestedOpen) return null;
    if (pendingNestedOpen.rowId !== selectedRowId) return null;
    if (pendingNestedOpen.sourceRowIndex !== selectedSourceRowIndex) return null;
    return pendingNestedOpen;
  }, [pendingNestedOpen, selectedRowId, selectedSourceRowIndex]);
  const detailSnapshot = useMemo<DetailSnapshot>(() => ({
    open: detailOpen,
    panelWidth: detailPanelWidth,
    documentPanel: {
      open: detailDocumentPanelVisible,
      width: detailDocumentPanelWidth,
      activeFieldName: activeDocumentFieldName,
      fields: Object.fromEntries(selectedDocumentFields.map((entry) => [entry.fieldName, entry.label])),
      status: documentContentError
        ? "error"
        : documentContentLoading
          ? "loading"
          : activeDocumentField?.documentId
            ? (documentContent?.status ?? "missing")
            : "empty",
      fieldName: activeDocumentField?.fieldName ?? null,
      fieldLabel: activeDocumentField?.fieldName ? (fieldViewConfigs[activeDocumentField.fieldName]?.presentation?.label ?? activeDocumentField.fieldName) : null,
      documentId: activeDocumentField?.documentId || null,
      title: documentContent?.status === "resolved"
        ? (documentContent.title ?? activeDocumentField?.label ?? activeDocumentField?.documentId ?? null)
        : activeDocumentField?.label ?? null,
      relativePath: documentContent?.status === "resolved" ? documentContent.relativePath : null,
      docRoot: documentIndex.docRoot,
      content: documentContent?.status === "resolved" ? documentContent.content : null,
      matches: documentContent?.status === "conflict" ? documentContent.matches : [],
      errorMessage: documentContentError ?? documentIndexError,
    },
    row: selectedRow ? projectDerivedFields(selectedRow, projectionContext) : null,
    allRows: rows,
    rowId: selectedRowId,
    sourceRowIndex: selectedSourceRowIndex,
    rowCount: visibleRowViews.length,
    visibleRowPosition: selectedVisibleRowPosition,
    previousRowTarget: previousVisibleRowTarget,
    nextRowTarget: nextVisibleRowTarget,
    sourcePath: selectedPath,
    dataSourceId: selectedDataFile?.dataSourceId ?? null,
    dataSourcePath: selectedDataFile?.displayPath ?? null,
    collectionPath,
    titleField,
    primaryKeyField: activeValidationPrimaryKeyField,
    detailOrder: discoverProjectedFields(fieldConfig.detailOrder, projectionContext),
    displayTypes: { ...fieldConfig.displayTypes, ...generatedDisplayTypes },
    fieldViewConfigs,
    validation: effectiveValidationSnapshot,
    relationOptions,
    relationConfigs: viewConfig.relations,
    relationBacklinks,
    primaryKeyImpacts,
    primaryKeySyncPlan,
    primaryKeySyncResult,
    commandSaving,
    entryActions: visibleEntryActions,
    entryActionRunningId,
    entryActionErrorMessage,
    entryActionStatus,
  }), [projectionContext, generatedDisplayTypes, allFields,
    detailOpen,
    detailPanelWidth,
    detailDocumentPanelOpen,
    detailDocumentPanelWidth,
    activeDocumentFieldName,
    selectedDocumentFields,
    activeDocumentField,
    fieldViewConfigs,
    documentContent,
    documentContentLoading,
    documentContentError,
    documentIndex.docRoot,
    documentIndexError,
    selectedRow,
    rows,
    selectedRowId,
    selectedSourceRowIndex,
    visibleRowViews.length,
    selectedVisibleRowPosition,
    previousVisibleRowTarget,
    nextVisibleRowTarget,
    selectedPath,
    selectedDataFile,
    collectionPath,
    titleField,
    activeValidationPrimaryKeyField,
    fieldConfig.detailOrder,
    fieldConfig.displayTypes,
    fieldViewConfigs,
    effectiveValidationSnapshot,
    relationOptions,
    viewConfig.relations,
    relationBacklinks,
    primaryKeyImpacts,
    primaryKeySyncPlan,
    primaryKeySyncResult,
    commandSaving,
    visibleEntryActions,
    entryActionRunningId,
    entryActionErrorMessage,
    entryActionStatus,
  ]);
  const sharedViewCollaborationMode = selectedViewProfileName
    ? (selectedViewProfile?.sharedViewCollaborationMode === "personal" ? "personal" : "team")
    : "team";
  const isPersonalSharedViewMode = sharedViewCollaborationMode === "personal";
  const toolbarSnapshot = useMemo<ToolbarSnapshot>(() => ({
    currentPath: selectedPath,
    collectionPath,
    viewProfiles,
    selectedViewProfileName,
    activeThemeId: uiPreferences.activeThemeId,
    baseFontSize: uiPreferences.baseFontSize,
    rowCount: rows.length,
    visibleCount: visibleRowViews.length,
    query: activeViewRenderState.query,
    autosaveState,
    commandSaving,
    closing,
    rebuilding,
    restarting,
    status: statusText,
    hiddenFields,
    hiddenFieldLabels,
    sharedViewPublishVisible: !isPersonalSharedViewMode && Boolean(
      activeCollectionKey
      && activeSharedView
      && hasViewDraft(currentSharedViewDraftState(), activeCollectionKey, activeSharedView.id),
    ),
    sharedViewPublishEnabled: !isPersonalSharedViewMode && Boolean(
      activeCollectionKey
      && activeSharedView
      && !commandSaving
      && hasViewDraft(currentSharedViewDraftState(), activeCollectionKey, activeSharedView.id),
    ),
    sharedViewPublishTooltip: "保存团队共享视图",
    sharedViewCollaborationMode,
    canUsePersonalSharedViewMode: Boolean(selectedViewProfileName),
    sharedViewModeHelpText: selectedViewProfileName
      ? sharedViewCollaborationMode === "personal"
        ? "共享视图改动将直接保存到项目，不再需要团队保存"
        : "共享视图改动先保存为草稿，需要手动发布"
      : "需先选择或创建命名视图配置",
    sharedViewDirectSaveRetryVisible: sharedViewDirectSavePending,
  }), [
    selectedPath,
    collectionPath,
    viewProfiles,
    selectedViewProfileName,
    uiPreferences.activeThemeId,
    uiPreferences.baseFontSize,
    rows.length,
    visibleRowViews.length,
    activeViewRenderState.query,
    autosaveState,
    commandSaving,
    closing,
    rebuilding,
    restarting,
    statusText,
    hiddenFields,
    hiddenFieldLabels,
    activeCollectionKey,
    activeSharedView,
    isPersonalSharedViewMode,
    sharedViewCollaborationMode,
    sharedViewDirectSavePending,
    selectedViewProfile,
  ]);
  const viewTabsSnapshot = useMemo<ViewTabsSnapshot>(() => ({
    views: orderedCollectionViews,
    topLevelItems: resolvedCollectionViews.topLevelItems,
    activeViewId: activeSharedView?.id ?? null,
    activeGroupId: resolvedCollectionViews.activeGroupId,
    expandedGroupId: resolvedCollectionViews.expandedGroupId,
    lastActiveViewIdByGroupId: resolvedCollectionViews.lastActiveViewIdByGroupId,
    dirtyViewIds,
    commandSaving,
    manualSaveDirty: toolbarDirty,
    filterBarVisible,
    hasActiveFilters: activeViewHasFilters,
    tableTextEditMode,
    viewOrderDirty,
    selectedFilePath: selectedPath,
    documentRoot: selectedPath ? (viewConfig.documentFiles[selectedPath]?.docRoot ?? "") : "",
    documentFields: documentFieldOptions,
    documentResolvedCount,
    documentConflictCount,
    documentIndexError,
  }), [
    orderedCollectionViews,
    resolvedCollectionViews,
    activeSharedView,
    dirtyViewIds,
    commandSaving,
    toolbarDirty,
    filterBarVisible,
    activeViewHasFilters,
    tableTextEditMode,
    viewOrderDirty,
    selectedPath,
    viewConfig.documentFiles,
    documentFieldOptions,
    documentResolvedCount,
    documentConflictCount,
    documentIndexError,
  ]);
  const viewFilterBarSnapshot = useMemo<ViewFilterBarSnapshot>(() => ({
    collectionKey: activeCollectionKey,
    view: activeView,
    fields: allFields,
    displayTypes: tableFieldConfig.displayTypes,
    fieldViewConfigs,
    fieldTypes: viewFilterFieldTypes,
    relationFilterOptions: viewFilterOptions,
    dirty: activeViewDirty,
    viewOrderDirty,
    commandSaving,
    autoOpenRuleId: pendingOpenFilterRuleId,
  }), [
    activeCollectionKey,
    activeView,
    allFields,
    tableFieldConfig.displayTypes,
    fieldViewConfigs,
    viewFilterFieldTypes,
    viewFilterOptions,
    activeViewDirty,
    viewOrderDirty,
    commandSaving,
    pendingOpenFilterRuleId,
  ]);
  const protectedSharedViewIconPackIds = useMemo(
    () => collectProtectedSharedViewIconPackIds(resolvedCollectionViews.topLevelItems),
    [resolvedCollectionViews.topLevelItems],
  );
  const appFrameStyle = useMemo(() => ({ "--sidebar-width": `${sidebarWidth}px` }) as CSSProperties, [sidebarWidth]);

  useLayoutEffect(() => {
    const target = pendingSidebarFocusRef.current;
    if (!target) return;
    const button = target === "collapse" ? collapseSidebarButtonRef.current : expandSidebarButtonRef.current;
    if (!button) return;
    button.focus();
    pendingSidebarFocusRef.current = null;
  }, [isSidebarCollapsed, model]);

  useEffect(() => {
    if (!protectedSharedViewIconPackIds.length) return;
    const missingPackIds = protectedSharedViewIconPackIds.filter((packId) => !isSharedViewIconPackLoaded(packId as any));
    if (!missingPackIds.length) return;
    let cancelled = false;
    void (async () => {
      await Promise.all(missingPackIds.map((packId) => loadSharedViewIconPack(packId as any)));
      if (!cancelled) {
        setSharedViewIconPackVersion((current) => current + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [protectedSharedViewIconPackIds]);

  useEffect(() => {
    const perfState = detailReorderPerfRef.current;
    if (
      !perfState.active
      || perfState.awaitingRows
      || perfState.awaitingFieldConfig
      || perfState.awaitingViewRows
      || perfState.awaitingIssues
      || perfState.awaitingBacklinks
      || perfState.awaitingMaintenance
      || perfState.awaitingMainContentRender
      || perfState.awaitingTableRender
      || perfState.awaitingDetailPanelRender
    ) return;
    markPerf("detail-reorder:stable");
    measurePerf("detail-reorder:total", "detail-reorder:start", "detail-reorder:stable");
    perfState.active = false;
  }, [fieldConfig, validationSnapshot]);

  useEffect(() => {
    document.querySelectorAll(".data-table tbody tr.selected-row").forEach((row) => row.classList.remove("selected-row"));
    if (!selectedRowId) return;
    document.querySelector(`.data-table tbody tr[data-row-id="${selectedRowId}"]`)?.classList.add("selected-row");
  }, [selectedRowId, collectionPath, visibleRowIds]);

  function mutate(mutator: () => void, edit?: ReferenceEdit, refreshLookups = true) {
    if (validationInvalidationRef.current.type !== "row-field") {
      validationInvalidationRef.current = { type: "full" };
    }
    mutator();
    referenceChanges.current.record(edit);
    if (refreshLookups) bumpDependencyRevision(value => value + 1);
    dataDirtyRef.current = true;
    setDataDirty(true);
    markAutosaveDirty("document");
    bumpDataRevision((value) => value + 1);
    bumpTableRevision((value) => value + 1);
  }

  function mutateViewConfig(mutator: (draft: ViewConfig) => void) {
    validationInvalidationRef.current = { type: "full" };
    setViewConfig((current) => {
      const next = cloneViewConfig(current);
      mutator(next);
      next.backlinks = syncBacklinksWithRelations(next.relations, next.backlinks) as Record<string, BacklinkConfig>;
      viewConfigRef.current = next;
      return next;
    });
    viewConfigDirtyRef.current = true;
    setViewConfigDirty(true);
    markAutosaveDirty("project-config");
    bumpTableRevision((value) => value + 1);
  }

  function mutateOptionFieldTransaction({
    mutateData,
    mutateViewConfigDraft,
  }: {
    mutateData?: () => void;
    mutateViewConfigDraft?: (draft: ViewConfig) => void;
  }) {
    if (mutateViewConfigDraft) {
      validationInvalidationRef.current = { type: "full" };
    } else if (validationInvalidationRef.current.type !== "row-field") {
      validationInvalidationRef.current = { type: "full" };
    }
    let changed = false;
    if (mutateData) {
      mutateData();
      bumpDependencyRevision(value => value + 1);
      referenceChanges.current.record();
      dataDirtyRef.current = true;
      setDataDirty(true);
      markAutosaveDirty("document");
      bumpDataRevision((value) => value + 1);
      changed = true;
    }
    if (mutateViewConfigDraft) {
      const nextViewConfig = cloneViewConfig(viewConfigRef.current);
      mutateViewConfigDraft(nextViewConfig);
      nextViewConfig.backlinks = syncBacklinksWithRelations(nextViewConfig.relations, nextViewConfig.backlinks) as Record<string, BacklinkConfig>;
      viewConfigRef.current = nextViewConfig;
      setViewConfig(nextViewConfig);
      viewConfigDirtyRef.current = true;
      setViewConfigDirty(true);
      markAutosaveDirty("project-config");
      changed = true;
    }
    if (changed) bumpTableRevision((value) => value + 1);
  }

  function mutateSelectedViewProfile(mutator: (draft: UserViewProfile) => void) {
    if (!selectedViewProfileName) return false;
    const current = normalizeUserViewProfile(selectedViewProfileRef.current);
    const next: UserViewProfile = {
      sidebarWidth: current.sidebarWidth,
      detailPanelWidth: current.detailPanelWidth,
      detailDocumentPanelOpen: current.detailDocumentPanelOpen,
      detailDocumentPanelWidth: current.detailDocumentPanelWidth,
      favoriteSharedViewIconIds: [...(current.favoriteSharedViewIconIds ?? [])],
      fileOrder: [...current.fileOrder],
      sidebarTree: cloneStoredSidebarTreeState(current.sidebarTree),
      lastActiveViews: { ...current.lastActiveViews },
      viewDrafts: { ...current.viewDrafts },
      viewOrderDrafts: { ...current.viewOrderDrafts },
      sharedViewCollaborationMode: current.sharedViewCollaborationMode,
      structureDrafts: { ...current.structureDrafts },
      ...(current.appearance ? { appearance: cloneUiPreferences(current.appearance) } : {}),
      viewLayouts: Object.fromEntries(Object.entries(current.viewLayouts).map(([key, views]) => [
        key,
        Object.fromEntries(Object.entries(views).map(([viewId, value]) => [
          viewId,
          {
            hidden: [...value.hidden],
            wrapped: [...value.wrapped],
            order: [...value.order],
            detailOrder: [...value.detailOrder],
            widths: { ...value.widths },
            ...(value.overrides ? { overrides: cloneLayoutOverrides(value.overrides) } : {}),
          },
        ])),
      ])),
      collections: { ...(current.collections ?? {}) },
    };
    mutator(next);
    if (detailReorderPerfRef.current.active) {
      markPerf("detail-reorder:after-profile-update");
      measurePerf("detail-reorder:profile-update", "detail-reorder:before-profile-update", "detail-reorder:after-profile-update");
    }
    selectedViewProfileRef.current = next;
    setSelectedViewProfile(next);
    profileDirtyRef.current = true;
    setProfileDirty(true);
    markAutosaveDirty("profile");
    return next;
  }

  function updateUiPreferences(mutator: (draft: UiPreferences) => void) {
    if (selectedViewProfileName) {
      let nextPreferences = defaultUiPreferences();
      const nextProfile = mutateSelectedViewProfile((draft) => {
        const next = cloneUiPreferences(draft.appearance);
        mutator(next);
        draft.appearance = normalizeUiPreferences(next);
        nextPreferences = draft.appearance;
      });
      if (nextProfile) {
        setUiPreferences(nextPreferences);
      }
      return;
    }
    setUiPreferences((current) => {
      const next = cloneUiPreferences(current);
      mutator(next);
      const normalized = normalizeUiPreferences(next);
      writeLocalUiPreferences(window.localStorage, normalized);
      return normalized;
    });
  }

  function handleChangeTheme(nextTheme: UiTheme) {
    updateUiPreferences((draft) => {
      draft.activeThemeId = nextTheme;
    });
  }

  function handleChangeBaseFontSize(nextFontSize: UiPreferences["baseFontSize"]) {
    updateUiPreferences((draft) => {
      draft.baseFontSize = nextFontSize;
    });
  }

  function updateActiveViewLayout(mutator: (draft: UserViewLayoutState) => void, options: { affectsTable?: boolean } = {}) {
    if (!selectedPath || !activeViewLayoutId) return;
    if (mutateSelectedViewProfile((draft) => {
      const nextProfile = mutateProfileViewLayoutState({
        profile: draft,
        path: selectedPath,
        collectionPath,
        viewId: activeViewLayoutId,
        mutator,
      });
      draft.viewLayouts = nextProfile.viewLayouts;
      draft.collections = nextProfile.collections;
    })) return;
    const next = readLocalViewState({
      path: selectedPath,
      collectionPath,
      viewId: activeViewLayoutId,
      localStorage: window.localStorage,
    });
    mutator(next);
    writeLocalViewState({
      path: selectedPath,
      collectionPath,
      viewId: activeViewLayoutId,
      state: next,
      localStorage: window.localStorage,
    });
    bumpLayoutRevision((value) => value + 1);
    if (options.affectsTable ?? true) {
      bumpTableRevision((value) => value + 1);
    }
  }

  function reportSharedDraftSaveFailure(error: unknown) {
    setStatus(error instanceof Error ? error.message : String(error));
  }

  function persistSharedDraftProfileState(next: SharedViewDraftState) {
    if (!selectedViewProfileNameRef.current) return;
    selectedViewProfileRef.current = {
      ...selectedViewProfileRef.current,
      lastActiveViews: next.lastActiveViews,
      viewDrafts: next.viewDrafts,
      viewOrderDrafts: next.viewOrderDrafts,
      structureDrafts: next.structureDrafts,
    };
    setViewDraftDirty(hasSharedDrafts(next));
    // Last-view changes share the ordinary debounced profile owner.
    profileDirtyRef.current = true;
    setProfileDirty(true);
    markAutosaveDirty("profile");
  }

  function updateSharedViewDraftAndPersist(mutator: (draft: SharedViewDraftState) => SharedViewDraftState) {
    if (!selectedViewProfileName) return false;
    const next = mutator(currentSharedViewDraftState());
    mutateSelectedViewProfile((draft) => {
      draft.lastActiveViews = next.lastActiveViews;
      draft.viewDrafts = next.viewDrafts;
      draft.viewOrderDrafts = next.viewOrderDrafts;
      draft.structureDrafts = next.structureDrafts;
    });
    persistSharedDraftProfileState(next);
    return true;
  }

  function replaceSharedViewDraftStateAndPersist(next: SharedViewDraftState) {
    if (!selectedViewProfileName) return false;
    mutateSelectedViewProfile((draft) => {
      draft.lastActiveViews = next.lastActiveViews;
      draft.viewDrafts = next.viewDrafts;
      draft.viewOrderDrafts = next.viewOrderDrafts;
      draft.structureDrafts = next.structureDrafts;
    });
    persistSharedDraftProfileState(next);
    return true;
  }

  async function enqueueSharedViewDirectSave(
    mutator: (config: SharedViewsConfig) => SharedViewsConfig,
    draftFallback?: SharedViewDraftState,
    successStatus?: string,
  ) {
    const fallbackCollectionKey = activeCollectionKey;
    sharedViewDirectSaveQueueRef.current = sharedViewDirectSaveQueueRef.current.then(async () => {
      const nextConfig = mutator(sharedViewsConfigRef.current);
      try {
        await saveSharedViews(nextConfig, activeProjectId);
        sharedViewsConfigRef.current = nextConfig;
        commitSharedViewsConfig(nextConfig);
        if (draftFallback && fallbackCollectionKey) {
          updateSharedViewDraftState(clearCollectionSharedDrafts(currentSharedViewDraftState(), fallbackCollectionKey));
        }
        setSharedViewDirectSavePending(false);
        sharedViewDirectSaveRetryRef.current = null;
        if (successStatus) setStatus(successStatus);
      } catch (error) {
        if (draftFallback) {
          updateSharedViewDraftState(draftFallback);
          sharedViewDirectSaveRetryRef.current = async () => {
            await saveSharedViews(nextConfig, activeProjectId);
            sharedViewsConfigRef.current = nextConfig;
            commitSharedViewsConfig(nextConfig);
            if (fallbackCollectionKey) {
              updateSharedViewDraftState(clearCollectionSharedDrafts(currentSharedViewDraftState(), fallbackCollectionKey));
            }
            setSharedViewDirectSavePending(false);
            sharedViewDirectSaveRetryRef.current = null;
            setStatus(successStatus ?? "");
          };
        }
        setSharedViewDirectSavePending(true);
        setStatus("共享视图自动保存失败");
      }
    });
    return sharedViewDirectSaveQueueRef.current;
  }

  function updateActiveViewDraft(patch: Partial<CollectionView>) {
    if (commandSaving) return;
    if (!activeCollectionKey || !activeSharedView) return;
    if (!activeView) return;
    const viewId = activeSharedView.id;
    if (isPersonalSharedViewMode) {
      const nextActiveView = {
        ...activeView,
        ...patch,
      };
      const draftFallback = {
        lastActiveViews: { ...currentSharedViewDraftState().lastActiveViews },
        viewDrafts: {
          ...currentSharedViewDraftState().viewDrafts,
          [activeCollectionKey]: {
            ...(currentSharedViewDraftState().viewDrafts[activeCollectionKey] ?? {}),
            [viewId]: {
              ...(currentSharedViewDraftState().viewDrafts[activeCollectionKey]?.[viewId] ?? {}),
              ...patch,
            },
          },
        },
        viewOrderDrafts: { ...currentSharedViewDraftState().viewOrderDrafts },
        structureDrafts: { ...currentSharedViewDraftState().structureDrafts },
      };
      void enqueueSharedViewDirectSave(
        (currentConfig) => updateSharedViewConfig(currentConfig, activeCollectionKey, viewId, nextActiveView) as SharedViewsConfig,
        draftFallback,
      );
      return;
    }
    if (updateSharedViewDraftAndPersist((current) => ({
      lastActiveViews: { ...current.lastActiveViews },
      viewDrafts: {
        ...current.viewDrafts,
        [activeCollectionKey]: {
          ...(current.viewDrafts[activeCollectionKey] ?? {}),
          [viewId]: {
            ...(current.viewDrafts[activeCollectionKey]?.[viewId] ?? {}),
            ...patch,
          },
        },
      },
      viewOrderDrafts: { ...current.viewOrderDrafts },
      structureDrafts: { ...current.structureDrafts },
    }))) {
      return;
    }
    setLocalSharedViewDrafts((current) => {
      const next = {
        lastActiveViews: { ...current.lastActiveViews },
        viewDrafts: {
          ...current.viewDrafts,
          [activeCollectionKey]: {
            ...(current.viewDrafts[activeCollectionKey] ?? {}),
            [viewId]: {
              ...(current.viewDrafts[activeCollectionKey]?.[viewId] ?? {}),
              ...patch,
            },
          },
        },
        viewOrderDrafts: { ...current.viewOrderDrafts },
        structureDrafts: { ...current.structureDrafts },
      };
      writeLocalSharedViewDrafts(window.localStorage, next);
      return next;
    });
    setViewDraftDirty(true);
  }

  function handleToolbarQueryChange(value: string) {
    if (!activeSharedView) return;
    const fallbackQuery = activeView?.query ?? "";
    const nextOverride = value === fallbackQuery ? null : value;
    setToolbarQueryOverride(nextOverride);
    updatePageContextQuery(window.localStorage, activeProjectId, {
      path: selectedPath,
      collectionPath,
      viewId: activeSharedView.id,
      query: value,
      fallbackQuery,
    });
  }

  function handleReorderFiles(fileOrder: string[], nextChildOrderByParent?: Record<string, string[]>) {
    const currentSidebarPreferences = resolveActiveSidebarPreferences(
      files,
      selectedViewProfileName,
      selectedViewProfileRef.current,
      window.localStorage,
    );
    const nextOrder = normalizeFileOrder(files, fileOrder);
    const nextSidebarTree = nextChildOrderByParent
      ? {
        ...cloneSidebarTreePreferences(currentSidebarPreferences.sidebarTree),
        childOrderByParent: Object.fromEntries(
          Object.entries(nextChildOrderByParent).map(([parentId, order]) => [parentId, [...order]]),
        ) as Record<string, string[]>,
      }
      : deriveSidebarTreePreferencesFromFileOrder(
        files,
        nextOrder,
        currentSidebarPreferences.sidebarTree,
      );
    const nextStoredSidebarTree = serializeSidebarTreeState(nextSidebarTree, currentSidebarPreferences.hasExplicitExpandedNodeIds);
    if (mutateSelectedViewProfile((draft) => {
      draft.fileOrder = nextOrder;
      draft.sidebarTree = nextStoredSidebarTree;
    })) return;
    writeLocalFileOrder(window.localStorage, nextOrder);
    writeStoredLocalSidebarTreePreferences(window.localStorage, nextStoredSidebarTree);
    bumpUiRevision((value) => value + 1);
  }

  function handleSidebarExpandedNodeIdsChange(nextExpandedNodeIds: string[] | null) {
    const currentSidebarPreferences = resolveActiveSidebarPreferences(
      files,
      selectedViewProfileName,
      selectedViewProfileRef.current,
      window.localStorage,
    );
    const rawSidebarTree = selectedViewProfileName
      ? selectedViewProfileRef.current.sidebarTree
      : readRawLocalSidebarTreePreferences(window.localStorage);
    const nextSidebarTree = cloneSidebarTreePreferences(rawSidebarTree);
    nextSidebarTree.expandedNodeIds = nextExpandedNodeIds ?? [];
    const nextStoredSidebarTree = serializeSidebarTreeState(nextSidebarTree, nextExpandedNodeIds != null);
    if (mutateSelectedViewProfile((draft) => {
      draft.sidebarTree = nextStoredSidebarTree;
    })) return;
    writeStoredLocalSidebarTreePreferences(window.localStorage, nextStoredSidebarTree);
    bumpUiRevision((value) => value + 1);
  }

  async function commitProfileSave(
    name: string,
    profile: UserViewProfile,
    projectId = activeProjectIdRef.current,
    revision = saveRevisionRef.current.profile,
    epoch = saveScopeEpochRef.current,
  ) {
    const snapshot = cloneDataRoot(normalizeUserViewProfile(profile));
    const isOwner = () => projectId === activeProjectIdRef.current && name === selectedViewProfileNameRef.current && epoch === saveScopeEpochRef.current;
    const previousTask = profileSavePromiseRef.current?.catch(() => {}) ?? Promise.resolve();
    const task = previousTask.then(() => saveViewProfile(name, snapshot, projectId));
    const trackedTask = task.finally(() => {
      if (profileSavePromiseRef.current === trackedTask) profileSavePromiseRef.current = null;
    });
    profileSavePromiseRef.current = trackedTask;
    try {
      await trackedTask;
      if (isOwner() && revision === saveRevisionRef.current.profile) {
        profileDirtyRef.current = false;
        setProfileDirty(false);
      }
    } catch (error) {
      if (isOwner()) {
        profileDirtyRef.current = true;
        setProfileDirty(true);
        setAutosaveState("error");
        setStatus("视图设置保存失败：" + (error instanceof Error ? error.message : String(error)));
      }
      throw error;
    }
  }

  async function flushPendingProfileSave() {
    while (profileSavePromiseRef.current) await profileSavePromiseRef.current;
  }

  function getRowIdAtSourceIndex(sourceIndex: number | null, store = collectionStore) {
    if (sourceIndex == null || !store) return null;
    return store.rowViews[sourceIndex]?.rowId ?? null;
  }

  function clearEntryActionFeedback() {
    entryActionWatchIdRef.current += 1;
    setEntryActionErrorMessage(null);
    setEntryActionStatus(null);
  }

  function dismissEntryActionStatus(status: DetailEntryActionStatus) {
    if (status.runId && activeProjectId && selectedPath && selectedSourceRowIndex != null) {
      dismissEntryActionRun({
        actionId: status.actionId,
        projectId: activeProjectId,
        sourcePath: selectedPath,
        collectionPath,
        rowId: selectedRowId,
        sourceRowIndex: selectedSourceRowIndex,
      }, status.runId);
    }
    clearEntryActionFeedback();
  }

  function buildCurrentEntryActionFeedbackSelection(): EntryActionFeedbackSelection {
    return {
      sourcePath: selectedPathRef.current,
      collectionPath: collectionPathRef.current,
      rowId: selectedRowIdRef.current,
      sourceRowIndex: selectedSourceRowIndexRef.current,
    };
  }

  function clearEntryActionFeedbackForSelection(nextSelection: EntryActionFeedbackSelection) {
    if (shouldPreserveEntryActionFeedback(buildCurrentEntryActionFeedbackSelection(), nextSelection)) {
      return;
    }
    clearEntryActionFeedback();
  }

  function setSelectedSourceRow(sourceIndex: number | null, rowId: string | null = getRowIdAtSourceIndex(sourceIndex)) {
    clearEntryActionFeedbackForSelection({
      sourcePath: selectedPathRef.current,
      collectionPath: collectionPathRef.current,
      rowId,
      sourceRowIndex: sourceIndex,
    });
    setSelectedRowIndex(sourceIndex);
    setSelectedRowIdState(rowId);
  }

  function flushSelectedSourceRow(sourceIndex: number | null, rowId: string | null = getRowIdAtSourceIndex(sourceIndex)) {
    flushSync(() => {
      clearEntryActionFeedbackForSelection({
        sourcePath: selectedPathRef.current,
        collectionPath: collectionPathRef.current,
        rowId,
        sourceRowIndex: sourceIndex,
      });
      setSelectedRowIndex(sourceIndex);
      setSelectedRowIdState(rowId);
    });
  }

  function resolveSourceIndexFromRowId(rowId: string | null, fallbackSourceIndex: number | null = null, store = collectionStore) {
    if (rowId && store) {
      const resolved = store.sourceIndexByRowId.get(rowId);
      if (resolved != null) return resolved;
    }
    return fallbackSourceIndex;
  }

  function updateValidationIssueOverride(
    rowIndex: number | null,
    rowId: string | null,
    fieldName: string,
    issue: ValidationIssue | null,
  ) {
    const resolvedRowIndex = rowIndex ?? resolveSourceIndexFromRowId(rowId, null);
    if (resolvedRowIndex == null) return;
    const issueKey = buildIssueKey(collectionStore, resolvedRowIndex, fieldName);
    setValidationIssueOverrides((current) => {
      const next = { ...current };
      if (issue) {
        next[issueKey] = issue;
      } else {
        delete next[issueKey];
      }
      return next;
    });
  }

  function resolveCellEditWrite(
    rowIndex: number | null,
    rowId: string | null,
    fieldName: string,
    value: unknown,
  ) {
    const resolvedRowIndex = rowIndex ?? resolveSourceIndexFromRowId(rowId, null);
    if (draftPolicy && fieldName === draftPolicy.key) return {value,issue:null};
    if (fieldName === activeValidationPrimaryKeyField && activeValidationPrimaryKeyField) {
      const result = resolveAutoSuffixedPrimaryKeyValue({
        rows,
        fieldName,
        value,
        excludeRowIndex: resolvedRowIndex ?? undefined,
      });
      return {
        value: result.value,
        issue: result.adjusted
          ? { severity: "warning" as const, message: `输入值重复，已自动改为 ${result.value}` }
          : null,
      };
    }
    return { value, issue: null };
  }

  function handleEditCell(rowIndex: number, fieldName: string, value: unknown) {
    if (!model || isDerivedField(fieldName, projectionContext)) return;
    const nextEdit = resolveCellEditWrite(rowIndex, null, fieldName, value);
    updateValidationIssueOverride(rowIndex, null, fieldName, nextEdit.issue);
    validationInvalidationRef.current = resolveValidationInvalidation(fieldName, null, rowIndex);
    mutate(() => setCellValue(model, collectionPath, rowIndex, fieldName, nextEdit.value),
      undefined, invalidatesLookups(fieldName, rows[rowIndex]));
  }

  function handleEditCellByRowId(rowId: string, fieldName: string, value: unknown) {
    if (!model || !documentStore || isDerivedField(fieldName, projectionContext)) return;
    const liveRow=collectionStore?.rowViews.find(item=>item.rowId===rowId)?.row;
    if(liveRow&&isTemplateProtectedField(liveRow,fieldName,inlineTemplates))return;
    const mapping=inlineTemplates.find(item=>item.field===fieldName);
    if(mapping&&typeof value==='string'){
      const row=collectionStore?.rowViews.find(item=>item.rowId===rowId)?.row;const original=row?.[fieldName];
      if(!original||typeof original!=='object'||Array.isArray(original)||!mapping.tableLanguage)return;
      value={...original,[mapping.tableLanguage]:value};
    }
    const nextEdit = resolveCellEditWrite(null, rowId, fieldName, value);
    updateValidationIssueOverride(null, rowId, fieldName, nextEdit.issue);
    validationInvalidationRef.current = resolveValidationInvalidation(fieldName, rowId, null);
    const key = (mapping as {key?:string}|undefined)?.key;
    const id = key && liveRow?.[key];
    const edit = mapping?.references && key && typeof id==='string' && collectionPath!=='$'
      ? {collection:collectionPath,key,id,field:fieldName,value:nextEdit.value} : undefined;
    mutate(() => setCellValueByRowId({ model, store: documentStore, collectionPath, rowId, fieldName, value: nextEdit.value }),
      edit, invalidatesLookups(fieldName, liveRow));
  }

  function handleTableEditCell(rowIndex: number, rowId: string | null, fieldName: string, value: unknown) {
    if (rowId) {
      handleEditCellByRowId(rowId, fieldName, value);
      return;
    }
    handleEditCell(rowIndex, fieldName, value);
  }

  function handleChangeFieldType(fieldName: string, displayType: FieldDisplayType) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath || !model || (displayType !== "Text" && displayType !== "Select" && displayType !== "Document")) return;
    const rowsInCollection = getRows(model, collectionPath) as DataRecord[];
    const relationKey = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    mutateViewConfig((draft) => {
      const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
      if (!key) return;
      const current = ensureFieldViewConfig(draft, key);
      current.type = displayType as RealFieldType;
      if (displayType === "Document") {
        delete draft.relations[relationKey];
      }
      if (displayType === "Select") {
        const discoveredValues = collectSingleSelectValues(rowsInCollection, fieldName);
        current.selectOptions = {
          ...Object.fromEntries(discoveredValues.map((value) => [value, { label: value, color: null }])),
          ...current.selectOptions,
        };
      }
    });
  }

  function handleConfigureRelation(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    if (!canConfigureRelationForField(fieldName)) {
      setStatus(`只有非标题、非主键且未启用关联文档的 Text、Select 或 Multi-select 字段可以设为关联字段`);
      return;
    }
    setRelationConfigField(fieldName);
  }

  async function handleClearRelation(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    const key = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    mutateViewConfig((draft) => {
      delete draft.relations[key];
    });
    setStatus(`已清除关联字段 ${fieldName}，对应反向关联列将自动隐藏`);
  }

  function handleConfigureDocument(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    if (!canConfigureDocumentForField(fieldName)) {
      setStatus(`只有未配置关联的 Text 或 Document 字段可以设为关联文档字段`);
      return;
    }
    setDocumentConfigField(fieldName);
  }

  function handleClearDocument(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    const key = buildDocumentFieldKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    mutateViewConfig((draft) => {
      delete draft.documentFields[key];
    });
    setStatus(`已取消字段 ${fieldName} 的关联文档配置`);
  }

  function confirmDocumentFieldConfig(enabled: boolean) {
    if (!selectedPath || !documentConfigField) return;
    setDocumentFieldEnabled(documentConfigField, enabled);
    setDocumentConfigField(null);
  }

  function handleConfigureFieldPresentation(fieldName: string) {
    if (!selectedPath) return;
    setFieldPresentationField(fieldName);
  }

  function confirmFieldPresentation(presentation: FieldViewConfig["presentation"] | null) {
    if (!selectedPath || !fieldPresentationField) return;
    const key = fieldViewConfigKey(selectedPath, collectionPath, fieldPresentationField);
    if (!key) return;
    mutateViewConfig((draft) => {
      const config = ensureFieldViewConfig(draft, key);
      if (presentation) config.presentation = presentation;
      else delete config.presentation;
    });
    setFieldPresentationField(null);
  }

  function setDocumentFieldEnabled(fieldName: string, enabled: boolean) {
    if (!selectedPath) return;
    if (enabled && !canConfigureDocumentForField(fieldName)) {
      setStatus(`只有未配置关联的 Text 或 Document 字段可以设为关联文档字段`);
      return;
    }
    const key = buildDocumentFieldKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    const relationKey = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    mutateViewConfig((draft) => {
      if (enabled) {
        delete draft.relations[relationKey];
        draft.documentFields[key] = { enabled: true };
      } else {
        delete draft.documentFields[key];
      }
    });
    setStatus(enabled ? `已启用字段 ${fieldName} 的关联文档` : `已关闭字段 ${fieldName} 的关联文档`);
  }

  function handleSaveDocumentRoot(docRoot: string) {
    if (!selectedPath) return;
    const nextDocRoot = docRoot.trim();
    mutateViewConfig((draft) => {
      if (!nextDocRoot) {
        delete draft.documentFiles[selectedPath];
        return;
      }
      draft.documentFiles[selectedPath] = { docRoot: nextDocRoot };
    });
    setStatus(nextDocRoot ? `已更新 ${selectedPath} 的文档根目录` : `已清除 ${selectedPath} 的文档根目录`);
  }

  async function handleRefreshDocumentIndex() {
    if (!selectedPath) return;
    setDocumentIndexError(null);
    const currentDocumentId = activeDocumentId;
    if (currentDocumentId) {
      setDocumentContentLoading(true);
      setDocumentContentError(null);
    }
    try {
      const response = await loadDocumentIndex(selectedPath, activeProjectId, { refresh: true });
      setDocumentIndex(response);
      if (currentDocumentId) {
        const nextContent = await loadDocumentContent(selectedPath, currentDocumentId, activeProjectId);
        setDocumentContent(nextContent);
        setDocumentContentError(null);
      }
      setStatus(`已重新加载 ${selectedPath} 的文档索引`);
    } catch (error) {
      setDocumentIndex({ docRoot: viewConfig.documentFiles[selectedPath]?.docRoot ?? null, entries: {} });
      setDocumentIndexError(error instanceof Error ? error.message : String(error));
      if (currentDocumentId) {
        setDocumentContent(null);
        setDocumentContentError(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (currentDocumentId) setDocumentContentLoading(false);
    }
  }

  function confirmRelationConfig(config: RelationConfig) {
    if (!selectedPath || !relationConfigField) return;
    if (!canConfigureRelationForField(relationConfigField)) {
      setStatus(`只有非标题、非主键且未启用关联文档的 Text、Select 或 Multi-select 字段可以设为关联字段`);
      setRelationConfigField(null);
      return;
    }
    const key = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [relationConfigField] });
    const documentKey = buildDocumentFieldKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [relationConfigField] });
    mutateViewConfig((draft) => {
      delete draft.documentFields[documentKey];
      draft.relations[key] = config;
    });
    setRelationConfigField(null);
  }

  function dismissPrimaryKeyCandidates() {
    if (!selectedCollectionKey) return;
    setDismissedCandidateKeys((current) => current.includes(selectedCollectionKey) ? current : [...current, selectedCollectionKey]);
  }

  function openPrimaryKeyCandidateDialog() {
    const nextValue = activePrimaryKeyCandidates.find((candidate) => candidate.confidence === "high")?.fieldName
      ?? activePrimaryKeyCandidates[0]?.fieldName
      ?? "";
    setSelectedPrimaryKeyCandidate(nextValue);
    setPrimaryKeyCandidateDialogOpen(true);
  }

  function confirmPrimaryKeyCandidate() {
    if (!selectedPath || !selectedPrimaryKeyCandidate) return;
    assignPrimaryKeyField(selectedPrimaryKeyCandidate);
    if (selectedCollectionKey) {
      setDismissedCandidateKeys((current) => current.filter((key) => key !== selectedCollectionKey));
    }
    setPrimaryKeyCandidateDialogOpen(false);
  }

  function handleSetTitleField(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    if (!canSetTitleField(fieldName)) {
      setStatus(`只有未配置关联的 Text 字段可以设为标题字段`);
      return;
    }
    const collectionKey = buildCollectionKey(selectedPath, collectionPath);
    if (viewConfig.titleFields[collectionKey] === fieldName) return;
    mutateViewConfig((draft) => {
      draft.titleFields[collectionKey] = fieldName;
    });
    setStatus(`已将 ${fieldName} 设为标题字段`);
  }

  function handleSetPrimaryKeyField(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!selectedPath) return;
    if (!canSetPrimaryKeyField(fieldName)) {
      setStatus("只有未配置关联的 Text 字段可以设为主键ID");
      return;
    }
    assignPrimaryKeyField(fieldName);
    if (selectedCollectionKey) {
      setDismissedCandidateKeys((current) => current.filter((key) => key !== selectedCollectionKey));
    }
    setStatus(`已将 ${fieldName} 设为主键ID`);
  }

  function assignPrimaryKeyField(fieldName: string) {
    if (!selectedPath) return;
    const collectionKey = buildCollectionKey(selectedPath, collectionPath);
    if (viewConfig.primaryKeys[collectionKey] === fieldName) return;
    mutateViewConfig((draft) => {
      draft.primaryKeys[collectionKey] = fieldName;
    });
  }

  function getCurrentBaseFieldType(fieldName: string): FieldDisplayType {
    if (!model) return fieldConfig.displayTypes[fieldName] ?? "Text";
    const rowsInCollection = getRows(model, collectionPath) as DataRecord[];
    return inferViewFilterFieldType(fieldName, rowsInCollection, fieldConfig.displayTypes);
  }

  function fieldHasRelationConfig(fieldName: string): boolean {
    if (!selectedPath) return false;
    const relationKey = buildRelationKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    return Boolean(viewConfig.relations[relationKey]);
  }

  function canSetTitleField(fieldName: string): boolean {
    return getCurrentBaseFieldType(fieldName) === "Text" && !fieldHasRelationConfig(fieldName);
  }

  function canSetPrimaryKeyField(fieldName: string): boolean {
    return getCurrentBaseFieldType(fieldName) === "Text" && !fieldHasRelationConfig(fieldName);
  }

  function canConfigureRelationForField(fieldName: string): boolean {
    if (!selectedPath) return false;
    const collectionKey = buildCollectionKey(selectedPath, collectionPath);
    const documentKey = buildDocumentFieldKey({ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: [fieldName] });
    const baseType = getCurrentBaseFieldType(fieldName);
    return (baseType === "Text" || baseType === "Select" || baseType === "Multi-select")
      && viewConfig.titleFields[collectionKey] !== fieldName
      && viewConfig.primaryKeys[collectionKey] !== fieldName
      && !viewConfig.documentFields[documentKey]?.enabled;
  }

  function canConfigureDocumentForField(fieldName: string): boolean {
    const baseType = getCurrentBaseFieldType(fieldName);
    return (baseType === "Text" || baseType === "Document") && !fieldHasRelationConfig(fieldName);
  }

  function handleHideField(fieldName: string) {
    if (!selectedPath) return;
    updateActiveViewLayout((draft) => {
      draft.hidden = addUnique(draft.hidden, fieldName);
    });
  }

  function handleUnhideField(fieldName: string) {
    if (!selectedPath) return;
    updateActiveViewLayout((draft) => {
      draft.hidden = draft.hidden.filter((value) => value !== fieldName);
    });
  }

  function handleUnhideAllFields() {
    if (!selectedPath) return;
    updateActiveViewLayout((draft) => {
      draft.hidden = [];
    });
  }

  function handleToggleWrapField(fieldName: string) {
    if (!selectedPath) return;
    updateActiveViewLayout((draft) => {
      draft.wrapped = draft.wrapped.includes(fieldName)
        ? draft.wrapped.filter((value) => value !== fieldName)
        : [...draft.wrapped, fieldName];
    });
  }

  function handleResizeField(fieldName: string, width: number) {
    if (!selectedPath) return;
    updateActiveViewLayout((draft) => {
      draft.widths[fieldName] = Math.round(width);
    });
  }

  function handleMoveField(fieldName: string, direction: "left" | "right") {
    if (!selectedPath || !model) return;
    const currentOrder = allFields;
    const index = currentOrder.indexOf(fieldName);
    const targetIndex = direction === "left" ? index - 1 : index + 1;
    if (index < 0 || targetIndex < 0 || targetIndex >= currentOrder.length) return;
    const nextOrder = [...currentOrder];
    [nextOrder[index], nextOrder[targetIndex]] = [nextOrder[targetIndex], nextOrder[index]];
    updateActiveViewLayout((draft) => {
      draft.order = nextOrder;
    });
  }

  function handleReorderFields(nextOrder: string[]) {
    if (!selectedPath || !model) return;
    const normalizedOrder = orderColumns(allFields, nextOrder);
    updateActiveViewLayout((draft) => {
      draft.order = normalizedOrder;
    });
  }

  function handleReorderDetailFields(nextOrder: string[]) {
    if (!selectedPath) return;
    detailReorderPerfRef.current.generation += 1;
    detailReorderPerfRef.current.active = true;
    detailReorderPerfRef.current.awaitingRows = false;
    detailReorderPerfRef.current.awaitingFieldConfig = true;
    detailReorderPerfRef.current.awaitingViewRows = false;
    detailReorderPerfRef.current.awaitingIssues = true;
    detailReorderPerfRef.current.awaitingBacklinks = false;
    detailReorderPerfRef.current.awaitingMaintenance = false;
    detailReorderPerfRef.current.awaitingMainContentRender = detailReorderReactProfilingEnabled;
    detailReorderPerfRef.current.awaitingTableRender = false;
    detailReorderPerfRef.current.awaitingDetailPanelRender = detailReorderReactProfilingEnabled;
    detailReorderPerfRef.current.awaitingViewTabsRender = detailReorderReactProfilingEnabled;
    detailReorderPerfRef.current.awaitingFilterBarRender = detailReorderReactProfilingEnabled && filterBarVisible;
    detailReorderPerfRef.current.awaitingPrimaryKeyBannerRender = detailReorderReactProfilingEnabled && showPrimaryKeyCandidateBanner && Boolean(selectedPath);
    markPerf("detail-reorder:start");
    markPerf("detail-reorder:before-profile-update");
    updateActiveViewLayout((draft) => {
      draft.detailOrder = [...nextOrder];
    }, { affectsTable: false });
  }

  function handleSort(fieldName: string, direction: "asc" | "desc" | null) {
    updateActiveViewDraft({ sorts: updateHeaderSorts(activeView?.sorts ?? [], fieldName, direction) as SortRule[] });
  }

  function handleAddFilter(fieldName: string, fieldType: FieldDisplayType) {
    if (!activeView) return;
    const currentRules = activeView.filters?.topLevelRules ?? [];
    const existingRule = currentRules.find((rule) => rule.field === fieldName);
    if (existingRule) {
      setFilterBarVisible(true);
      setPendingOpenFilterRuleId(existingRule.id);
      return;
    }
    const nextRule = createDefaultFilterRule(fieldName, fieldType, currentRules);
    setFilterBarVisible(true);
    setPendingOpenFilterRuleId(nextRule.id);
    updateActiveViewDraft({ filters: withRules(activeView.filters, [...currentRules, nextRule]) as FilterGroup });
  }

  async function handleCreateFormalFilterOption(input: CreateFilterOptionInput): Promise<MultiSelectOptionView[]> {
    if (!selectedPath) return input.options;
    const normalized = input.value.trim();
    if (!normalized) return input.options;
    const nextOptions = input.options.some((option) => option.value === normalized)
      ? input.options
      : [...input.options, { value: normalized, label: normalized, color: null }];
    mutateOptionFieldTransaction({
      mutateViewConfigDraft: (draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, input.field);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        draft.fields[key] = {
          ...current,
          selectOptions: input.fieldType === "Select"
            ? buildOptionConfigFromOptions(nextOptions) as typeof current.selectOptions
            : current.selectOptions,
          multiSelectOptions: input.fieldType === "Multi-select"
            ? buildOptionConfigFromOptions(nextOptions) as typeof current.multiSelectOptions
            : current.multiSelectOptions,
        };
      },
    });
    return nextOptions;
  }

  function handleCommitMultiSelectOptionFieldDraft(rowIndex: number, fieldName: string, patch: OptionFieldDraftCommit) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!model) return;
    const needsDataMutation = patch.valueChanged || patch.renamedOptions.length > 0 || patch.deletedOptionValues.length > 0;
    const needsViewConfigMutation = patch.optionsChanged || patch.orderChanged;
    validationInvalidationRef.current = !needsViewConfigMutation && needsDataMutation
      ? (
        patch.renamedOptions.length === 0 && patch.deletedOptionValues.length === 0
          ? resolveValidationInvalidation(fieldName, null, rowIndex)
          : { type: "field", fieldName }
      )
      : { type: "full" };
    mutateOptionFieldTransaction({
      mutateData: needsDataMutation ? () => {
        const rows = getRows(model, collectionPath) as DataRecord[];
        for (const rename of patch.renamedOptions) {
          renameMultiSelectOptionInRows(rows, fieldName, rename.previousValue, rename.nextValue);
        }
        for (const optionValue of patch.deletedOptionValues) {
          removeMultiSelectOptionFromRows(rows, fieldName, optionValue);
        }
        setCellValue(model, collectionPath, rowIndex, fieldName, patch.nextSelectedValues);
      } : undefined,
      mutateViewConfigDraft: needsViewConfigMutation ? (draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        draft.fields[key] = {
          ...current,
          multiSelectOptions: buildOptionConfigFromOptions(patch.nextOptions) as typeof current.multiSelectOptions,
        };
      } : undefined,
    });
  }

  function handleCommitSelectOptionFieldDraft(rowIndex: number, fieldName: string, patch: OptionFieldDraftCommit) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!model) return;
    const needsDataMutation = patch.valueChanged || patch.renamedOptions.length > 0 || patch.deletedOptionValues.length > 0;
    const needsViewConfigMutation = patch.optionsChanged || patch.orderChanged;
    validationInvalidationRef.current = !needsViewConfigMutation && needsDataMutation
      ? (
        patch.renamedOptions.length === 0 && patch.deletedOptionValues.length === 0
          ? resolveValidationInvalidation(fieldName, null, rowIndex)
          : { type: "field", fieldName }
      )
      : { type: "full" };
    mutateOptionFieldTransaction({
      mutateData: needsDataMutation ? () => {
        const rows = getRows(model, collectionPath) as DataRecord[];
        for (const rename of patch.renamedOptions) {
          renameSingleSelectOptionInRows(rows, fieldName, rename.previousValue, rename.nextValue);
        }
        for (const optionValue of patch.deletedOptionValues) {
          removeSingleSelectOptionFromRows(rows, fieldName, optionValue);
        }
        setCellValue(model, collectionPath, rowIndex, fieldName, patch.nextSelectedValues[0] ?? null);
      } : undefined,
      mutateViewConfigDraft: needsViewConfigMutation ? (draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        draft.fields[key] = {
          ...current,
          selectOptions: buildOptionConfigFromOptions(patch.nextOptions) as typeof current.selectOptions,
        };
      } : undefined,
    });
  }

  function handleTableCommitSelectOptionFieldDraft(
    rowIndex: number,
    rowId: string | null,
    fieldName: string,
    patch: OptionFieldDraftCommit,
  ) {
    if (rowId) {
      handleCommitSelectOptionFieldDraftByRowId(rowId, fieldName, patch);
      return;
    }
    handleCommitSelectOptionFieldDraft(rowIndex, fieldName, patch);
  }

  async function handleSelectViewProfile(name: string) {
    if (!(await flushBeforeDocumentTransition())) return;
    saveScopeEpochRef.current += 1;
    const nextName = name === localProfileOptionValue ? null : name;
    selectedViewProfileNameRef.current = nextName;
    setSelectedViewProfileName(nextName);
  }

  async function handleCreateViewProfile() {
    const name = newProfileName.trim();
    if (!name) return;
    const activeSnapshot = selectedPath && activeViewLayoutId
      ? readViewLayoutState({
        mode: selectedViewProfileName ? "profile" : "local",
        path: selectedPath,
        collectionPath,
        viewId: activeViewLayoutId,
        localState: readLocalViewState({
          path: selectedPath,
          collectionPath,
          viewId: activeViewLayoutId,
          localStorage: window.localStorage,
        }),
        profile: selectedViewProfileName ? selectedViewProfile : null,
      })
      : emptyLocalViewState();
    const profile = buildProfileFromCurrentView(selectedPath, collectionPath, {
      ...fieldConfig,
      hidden: new Set(activeSnapshot.hidden),
      wrapped: new Set(activeSnapshot.wrapped),
      widths: { ...activeSnapshot.widths },
      order: [...activeSnapshot.order],
      detailOrder: [...activeSnapshot.detailOrder],
    }, activeViewLayoutId, activeSnapshot.sidebarWidth ?? sidebarWidth, activeSnapshot.detailPanelWidth ?? detailPanelWidth, detailDocumentPanelOpen, detailDocumentPanelWidth, normalizeFileOrder(
      files,
      selectedViewProfileName ? selectedViewProfile.fileOrder : readLocalFileOrder(window.localStorage),
    ), resolveActiveSidebarPreferences(files, selectedViewProfileName, selectedViewProfile, window.localStorage).sidebarTree, uiPreferences);
    try {
      await saveViewProfile(name, profile, activeProjectId);
      setViewProfiles((current) => current.includes(name) ? current : [...current, name].sort((left, right) => left.localeCompare(right, undefined, { numeric: true })));
      setSelectedViewProfileName(name);
      setSelectedViewProfile(profile);
      setNewProfileName("");
      setNewProfileOpen(false);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    }
  }

  function selectRow(rowIndex: number, rowId: string | null = null) {
    flushSelectedSourceRow(rowIndex, rowId ?? getRowIdAtSourceIndex(rowIndex));
  }

  function selectRowById(rowId: string | null, sourceRowIndex: number | null = null) {
    const resolvedSourceIndex = resolveSourceIndexFromRowId(rowId, sourceRowIndex);
    flushSelectedSourceRow(resolvedSourceIndex, rowId ?? getRowIdAtSourceIndex(resolvedSourceIndex));
  }

  function beginSidebarResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = sidebarWidth;
    document.body.classList.add("is-resizing-sidebar");

    function onPointerMove(moveEvent: PointerEvent) {
      const nextWidth = clampSidebarWidth(startWidth + moveEvent.clientX - startX);
      setSidebarWidth(nextWidth);
    }

    function onPointerUp(upEvent: PointerEvent) {
      const nextWidth = clampSidebarWidth(startWidth + upEvent.clientX - startX);
      setSidebarWidth(nextWidth);
      if (!mutateSelectedViewProfile((draft) => { draft.sidebarWidth = nextWidth; })) {
        if (selectedPath && activeViewLayoutId) {
          const nextState = readLocalViewState({
            path: selectedPath,
            collectionPath,
            viewId: activeViewLayoutId,
            localStorage: window.localStorage,
          });
          writeLocalViewState({
            path: selectedPath,
            collectionPath,
            viewId: activeViewLayoutId,
            state: {
              ...nextState,
              sidebarWidth: nextWidth,
            },
            localStorage: window.localStorage,
          });
        } else {
          localStorage.setItem(sidebarWidthStorageKey, String(nextWidth));
        }
      }
      document.body.classList.remove("is-resizing-sidebar");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    }

    function onPointerCancel() {
      document.body.classList.remove("is-resizing-sidebar");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
  }

  function setSidebarCollapsed(next: boolean, focusTarget?: "collapse" | "expand") {
    if (focusTarget) pendingSidebarFocusRef.current = focusTarget;
    writeSidebarCollapsed(window.localStorage, next);
    setIsSidebarCollapsed(next);
  }

  function handleDetailPanelWidthChange(width: number) {
    setDetailPanelWidth(clampDetailPanelWidth(width));
  }

  function commitDetailPanelWidth(width: number) {
    const nextWidth = clampDetailPanelWidth(width);
    setDetailPanelWidth(nextWidth);
    if (!mutateSelectedViewProfile((draft) => { draft.detailPanelWidth = nextWidth; })) {
      if (selectedPath && activeViewLayoutId) {
        const nextState = readLocalViewState({
          path: selectedPath,
          collectionPath,
          viewId: activeViewLayoutId,
          localStorage: window.localStorage,
        });
        writeLocalViewState({
          path: selectedPath,
          collectionPath,
          viewId: activeViewLayoutId,
          state: {
            ...nextState,
            detailPanelWidth: nextWidth,
          },
          localStorage: window.localStorage,
        });
      } else {
        localStorage.setItem(detailPanelWidthStorageKey, String(nextWidth));
      }
    }
  }

  async function handleRunDetailEntryAction(actionId: string) {
    if (entryActionRunningId) return;
    if (!activeProjectId || !selectedPath || selectedSourceRowIndex == null) return;
    const action = visibleEntryActions.find((candidate) => candidate.id === actionId);
    const actionLabel = action?.label ?? actionId;
    setEntryActionErrorMessage(null);
    setEntryActionStatus({
      actionId,
      tone: "running",
      title: `${actionLabel} 运行中`,
      detail: "正在保存当前条目并等待自动化执行完成。",
    });
    const watchId = entryActionWatchIdRef.current + 1;
    entryActionWatchIdRef.current = watchId;
    setEntryActionRunningId(actionId);
    try {
      flushActiveTextEditorDraft();
      const flushResult = await saveCoordinator.flush("flush");
      if (flushResult.outcome === "blocked-confirmation") {
        const blockedMessage = describeEntryActionFlushBlockedMessage(actionLabel, flushResult);
        setEntryActionErrorMessage(blockedMessage);
        setEntryActionStatus({
          actionId,
          tone: "warning",
          title: `${actionLabel} 尚未发起`,
          detail: blockedMessage,
        });
        return;
      }
      if (flushResult.outcome === "error") {
        const failedMessage = "当前改动保存失败，自动化尚未发起。";
        setEntryActionErrorMessage(failedMessage);
        setEntryActionStatus({
          actionId,
          tone: "error",
          title: `${actionLabel} 执行失败`,
          detail: failedMessage,
        });
        return;
      }
      if (flushResult.outcome !== "saved" && flushResult.outcome !== "idle") {
        throw new Error("当前改动尚未完成保存，请稍后再执行自动化。");
      }
      if (activeProjectIdRef.current !== activeProjectId || selectedPathRef.current !== selectedPath
        || collectionPathRef.current !== collectionPath) {
        throw new Error("当前文档已切换，请在目标条目中重新执行自动化。");
      }
      // Detail rows are copies. Resolve the live source after flushing editor drafts.
      const target = resolveEntryActionTargetSnapshot(modelRef.current, collectionPath, selectedRowId);
      const expectedRowDigest = action?.execution.resultPolicy === "proposal"
        ? await rowDigestBrowser(target.row)
        : undefined;
      const result = await runEntryAction({
        projectId: activeProjectId,
        actionId,
        sourcePath: selectedPath,
        collectionPath,
        rowId: selectedRowId,
        sourceRowIndex: target.sourceRowIndex,
        expectedRowDigest,
        idempotencyKey: crypto.randomUUID(),
      });
      const started = result.status === "promotion_pending"
        ? await (async () => {
          if (result.identityCreated) {
            await openDocumentAt(selectedPath, collectionPath, undefined, detailOpen, activeProjectId, result.receipt.durableId);
          }
          return ackStartEntryAction({ projectId: activeProjectId, pendingActionToken: result.pendingActionToken });
        })()
        : result;
      setEntryActionStatus({
        actionId,
        runId: started.runId,
        startedAt: started.acceptedAt ?? null,
        phase: started.phase ?? "queued",
        tone: "running",
        title: `${actionLabel} 已排队`,
        detail: "自动化已受理，正在准备执行资料。",
      });
      if (started.message) {
        setEntryActionErrorMessage(started.message);
      }
      const waitOutcome = await waitForEntryActionResultWithBackground({
        loadResult: loadEntryActionResult,
        onEnterBackgroundWait: () => {
          setEntryActionStatus({
            actionId,
            runId: started.runId,
            tone: "running",
            title: `${actionLabel} 仍在执行`,
            detail: "自动化耗时较长，仍在后台等待完成结果。结果返回后会自动更新。",
          });
        },
        onPendingResult: (pendingResult) => {
          setEntryActionStatus(buildEntryActionDetailStatus(actionId, actionLabel, pendingResult));
        },
        projectId: activeProjectId,
        runId: started.runId,
        shouldContinue: () => entryActionWatchIdRef.current === watchId,
      });
      const finalResult = resolveEntryActionWaitOutcome(actionId, actionLabel, waitOutcome);
      if (!finalResult) return;
      const output = finalResult.outputPath
        ? (await loadEntryActionOutput(finalResult.runId, activeProjectId).catch(() => null))?.output ?? null
        : null;
      const finalStatus = buildEntryActionDetailStatus(actionId, actionLabel, finalResult, output);
      setEntryActionStatus(finalStatus);
      if (finalResult.message) setEntryActionErrorMessage(finalResult.message);
      if (finalResult.outcome === "completed_with_writeback" || finalResult.outcome === "completed_without_changes") {
        if (action?.execution.kind === "project-command") {
          if (activeProjectIdRef.current !== activeProjectId || selectedPathRef.current !== selectedPath || !modelRef.current) return;
          flushActiveTextEditorDraft();
          for (let refreshAttempt = 0; refreshAttempt < 3; refreshAttempt++) {
          const savedBaseline = savedDocumentRootRef.current;
          const persisted = await loadDocument(selectedPath, activeProjectId, {fresh:true});
          const policyResponse = await readJson(`/api/field-write-policy?projectId=${encodeURIComponent(activeProjectId)}`,{fresh:true});

          const policies = policyResponse;
          if (activeProjectIdRef.current !== activeProjectId || selectedPathRef.current !== selectedPath || !modelRef.current) return;
          if (savedDocumentRootRef.current !== savedBaseline) continue;
          const applicablePolicies = policies.policies.filter((p: {file:string}) => p.file === selectedPath);
          const result = refreshCommandDocument(savedBaseline, modelRef.current.root, persisted.root, applicablePolicies);
          const next = {...persisted, ...buildDocumentModel(result.root, persisted.format, selectedPath), documentEtag:persisted.documentEtag} as DocumentModel;
          savedDocumentRootRef.current = cloneDataRoot(persisted.root);
          modelRef.current = next;
          setModel(next);
          dataDirtyRef.current = result.keptDraft;
          setDataDirty(result.keptDraft);
          window.dispatchEvent(new Event("inline-template-generation-adopted"));
          if (result.keptDraft) setEntryActionStatus({...finalStatus,detail:"生成已保存；期间新增的源文草稿已保留，请为新内容重新生成。"});
          return;
          }
          setEntryActionErrorMessage("生成已保存；连续自动保存期间未回载旧快照，当前输入已保留。请稍后重新打开以同步生成产物。");
          return;
        }
        await openDocumentAt(
          selectedPathRef.current ?? selectedPath,
          collectionPathRef.current,
          selectedSourceRowIndexRef.current ?? selectedSourceRowIndex,
          true,
          activeProjectId,
          selectedRowIdRef.current ?? selectedRowId,
          true,
        );
      }
    } catch (error) {
      if (error instanceof EntryActionResultWaitCancelledError) return;
      const errorMessage = error instanceof Error ? error.message : String(error);
      setEntryActionErrorMessage(errorMessage);
      setEntryActionStatus({
        actionId,
        tone: "error",
        title: `${actionLabel} 执行失败`,
        detail: errorMessage,
      });
    } finally {
      setEntryActionRunningId(null);
    }
  }

  function describeEntryActionFlushBlockedMessage(
    actionLabel: string,
    flushResult: Awaited<ReturnType<typeof saveCoordinator.flush>>,
  ) {
    if (flushResult.outcome !== "blocked-confirmation") {
      return `${actionLabel} 尚未发起。`;
    }
    if (flushResult.reason === "primary-key-blocking") {
      return flushResult.message
        ? `当前条目未保存，且主键同步校验未通过：${flushResult.message}`
        : "当前条目未保存，且主键同步校验未通过，自动化尚未发起。";
    }
    if (flushResult.reason === "primary-key-confirmation") {
      return flushResult.message
        ? `当前条目未保存，且需要先确认主键同步影响：${flushResult.message}`
        : "当前条目未保存，且需要先确认主键同步影响，自动化尚未发起。请先处理顶部待确认。";
    }
    return flushResult.message ?? "当前条目还有待确认的保存项，自动化尚未发起。请先处理顶部待确认。";
  }

  function buildEntryActionDetailStatus(
    actionId: string,
    actionLabel: string,
    result: EntryActionRunResult,
    output: string | null = null,
  ): DetailEntryActionStatus {
    const presentation = presentEntryActionResult(result, actionLabel);
    if (presentation) return { actionId, runId: result.runId, ...presentation, output };
    if (result.outcome === "completed_with_writeback") {
      const changedFields = result.writebackCheck?.changedFields?.length
        ? `已观察到字段变更：${result.writebackCheck.changedFields.join("、")}`
        : "已观察到目标条目写回。";
      if (result.reason === "codex_exec_timeout") {
        return {
          actionId,
          runId: result.runId,
          tone: "warning",
          title: `${actionLabel} 已写回（执行超时）`,
          detail: result.message ?? `自动化在等待上限内未正常结束，但${changedFields}`,
          output,
        };
      }
      return {
        actionId,
        runId: result.runId,
        tone: "success",
        title: `${actionLabel} 已写回`,
        detail: result.message ?? changedFields,
        output,
      };
    }
    if (result.outcome === "completed_without_changes") {
      if (result.resultOnly) {
        const needsAttention = ["stopped", "blocked", "failed", "evidence_insufficient", "changes_required"]
          .includes(result.resultStatus ?? "");
        return {
          actionId,
          runId: result.runId,
          tone: needsAttention ? "warning" : "success",
          title: needsAttention ? `${actionLabel} 需要处理` : `${actionLabel} 已完成`,
          detail: result.message ?? "检查已经完成，请查看执行输出。",
          output,
        };
      }
      return {
        actionId,
        runId: result.runId,
        tone: "warning",
        title: `${actionLabel} 已完成（无变更）`,
        detail: result.message ?? "自动化已完成，正式文件没有提交变更。",
        output,
      };
    }
    if (result.outcome === "rejected" || result.outcome === "conflicted") {
      return {
        actionId,
        runId: result.runId,
        tone: "warning",
        title: result.outcome === "conflicted" ? `${actionLabel} 提交冲突` : `${actionLabel} 未执行`,
        detail: result.message ?? result.reason ?? (result.outcome === "conflicted" ? "自动化提交与当前文件冲突，未写入。" : "自动化请求被拒绝，未进入执行。"),
        output,
      };
    }
    if (result.outcome === "timed_out") {
      return { actionId, runId: result.runId, tone: "warning", title: `${actionLabel} 执行超时`, detail: result.message ?? "自动化执行超时，已安全结束。", output };
    }
    if (result.outcome === "failed_needs_recovery") {
      return { actionId, runId: result.runId, tone: "error", title: `${actionLabel} 等待恢复`, detail: result.message ?? "自动化未能证明安全终态，已保留恢复证据。", output };
    }
    if (result.outcome === "failed") {
      return {
        actionId,
        runId: result.runId,
        tone: "error",
        title: `${actionLabel} 执行失败`,
        detail: result.message ?? result.reason ?? "自动化执行失败。",
        output,
      };
    }
    return {
      actionId,
      runId: result.runId,
      startedAt: result.startedAt,
      phase: result.phase,
      tone: "running",
      title: `${actionLabel} ${entryActionPhaseLabel(result.phase)}`,
      detail: entryActionPhaseDetail(result.phase),
      output,
    };
  }

  function entryActionPhaseLabel(phase: EntryActionRunResult["phase"]) {
    if (phase === "queued") return "已排队";
    if (phase === "preparing_input") return "准备资料中";
    if (phase === "preflight_running") return "运行前检查中";
    if (phase === "proposal_ready") return "校验提案中";
    if (phase === "committing") return "提交中";
    return "运行中";
  }

  function entryActionPhaseDetail(phase: EntryActionRunResult["phase"]) {
    if (phase === "queued") return "自动化已受理，正在等待准备。";
    if (phase === "preparing_input") return "正在准备此自动化声明的项目资料。";
    if (phase === "preflight_running") return "正在运行自动化的本地前置检查。";
    if (phase === "proposal_ready") return "自动化已返回提案，正在校验其写入权限。";
    if (phase === "committing") return "正在提交经过校验的条目变更。";
    return "自动化仍在执行，正在等待完成结果。";
  }

  async function waitForEntryActionResult(runId: string, projectId: string): Promise<EntryActionRunResult> {
    const outcome = await waitForEntryActionResultWithBackground({
      loadResult: loadEntryActionResult,
      projectId,
      runId,
    });
    if (outcome.kind === "completed") return outcome.result;
    throw new Error("自动化后台等待超时，仍未收到完成结果。");
  }

  function resolveEntryActionWaitOutcome(
    actionId: string,
    actionLabel: string,
    outcome: WaitForEntryActionResultOutcome,
  ) {
    if (outcome.kind === "completed") return outcome.result;
    setEntryActionStatus({
      actionId,
      tone: "warning",
      title: `${actionLabel} 仍未完成`,
      detail: "自动化已长时间运行，当前页面暂时停止等待。你可以稍后刷新页面再次查看最终写回结果。",
    });
    return null;
  }

  function persistDetailDocumentPanelOpen(nextOpen: boolean) {
    setDetailDocumentPanelOpen(nextOpen);
    if (mutateSelectedViewProfile((draft) => { draft.detailDocumentPanelOpen = nextOpen; })) return;
    localStorage.setItem(detailDocumentPanelOpenStorageKey, nextOpen ? "1" : "0");
  }

  function handleDetailDocumentPanelWidthChange(width: number) {
    setDetailDocumentPanelWidth(clampDetailDocumentPanelWidth(width));
  }

  function commitDetailDocumentPanelWidth(width: number) {
    const nextWidth = clampDetailDocumentPanelWidth(width);
    setDetailDocumentPanelWidth(nextWidth);
    if (mutateSelectedViewProfile((draft) => { draft.detailDocumentPanelWidth = nextWidth; })) return;
    localStorage.setItem(detailDocumentPanelWidthStorageKey, String(nextWidth));
  }

  function toggleDocumentPanel(fieldName?: string) {
    if (fieldName) setActiveDocumentFieldName(fieldName);
    const shouldClose = detailDocumentPanelOpen && (!fieldName || fieldName === activeDocumentFieldName);
    persistDetailDocumentPanelOpen(!shouldClose);
  }

  function openDetail(rowIndex: number) {
    const nextRowId = getRowIdAtSourceIndex(rowIndex);
    flushSync(() => {
      clearEntryActionFeedbackForSelection({
        sourcePath: selectedPathRef.current,
        collectionPath: collectionPathRef.current,
        rowId: nextRowId,
        sourceRowIndex: rowIndex,
      });
      setSelectedRowIndex(rowIndex);
      setSelectedRowIdState(nextRowId);
      setDetailOpen(true);
    });
  }

  function openDetailForRow(rowIndex: number, rowId: string | null) {
    const resolvedSourceIndex = resolveSourceIndexFromRowId(rowId, rowIndex);
    const resolvedRowId = rowId ?? getRowIdAtSourceIndex(resolvedSourceIndex);
    flushSync(() => {
      clearEntryActionFeedbackForSelection({
        sourcePath: selectedPathRef.current,
        collectionPath: collectionPathRef.current,
        rowId: resolvedRowId,
        sourceRowIndex: resolvedSourceIndex,
      });
      setSelectedRowIndex(resolvedSourceIndex);
      setSelectedRowIdState(resolvedRowId);
      setDetailOpen(true);
    });
  }

  function openNestedDetailForRow(rowIndex: number, rowId: string | null, fieldName: string) {
    const resolvedSourceIndex = resolveSourceIndexFromRowId(rowId, rowIndex);
    const resolvedRowId = rowId ?? getRowIdAtSourceIndex(resolvedSourceIndex);
    flushSync(() => {
      clearEntryActionFeedbackForSelection({
        sourcePath: selectedPathRef.current,
        collectionPath: collectionPathRef.current,
        rowId: resolvedRowId,
        sourceRowIndex: resolvedSourceIndex,
      });
      setSelectedRowIndex(resolvedSourceIndex);
      setSelectedRowIdState(resolvedRowId);
      setDetailOpen(true);
      setPendingNestedOpen({
        rowId: resolvedRowId,
        sourceRowIndex: resolvedSourceIndex,
        fieldName,
        requestKey: Date.now() + Math.random(),
      });
    });
  }

  function handleAddRow() {
    if (!model) return;
    const columns = getMainColumns(model, collectionPath);
    const nextRow: DataRecord = {};
    for (const fieldName of columns) {
      nextRow[fieldName] = defaultEmptyValue(viewFilterFieldTypes[fieldName] ?? fieldConfig.displayTypes[fieldName]);
    }
    const seededValues = deriveNewRowSeedValues(activeViewRenderState.filters, viewFilterFieldTypes);
    for (const [fieldName, value] of Object.entries(seededValues)) {
      if (columns.includes(fieldName)) nextRow[fieldName] = value;
    }
    mutate(() => {
      addRow(model, collectionPath, nextRow);
      trackInsertion(model,rows.length-1);
      setSelectedSourceRow(rows.length-1, null);
    });
  }

  function draftControls(){
    if(!draftPolicy || !model) return null;
    return <div className="draft-filter">
      {insertion.current && <button type="button" onClick={()=>{
        if(!insertion.current?.toggle()) {insertion.current=null; bumpTableRevision(value=>value+1);return;}
        validationInvalidationRef.current={type:"full"};
        mutate(()=>setSelectedSourceRow(null,null));
      }}>{insertion.current.inserted?"撤销新增草稿":"重做新增草稿"}</button>}
      <select aria-label="记录状态" value={draftFilter} onChange={event=>setDraftFilter(event.target.value)}>
        <option value="all">全部</option><option value="draft">草稿</option><option value="published">正式</option>
      </select>
      <input aria-label="粘贴为草稿" placeholder="粘贴 JSON 为新草稿" readOnly onPaste={event=>{
        event.preventDefault();
        let parsed;
        try{parsed=JSON.parse(event.clipboardData.getData('text/plain'));}
        catch{event.currentTarget.placeholder="需要 JSON 对象或数组";return;}
        const incoming=Array.isArray(parsed)?parsed:[parsed];
        if(!incoming.length||incoming.some(row=>!row||Array.isArray(row)||typeof row!=="object")){
          event.currentTarget.placeholder="需要 JSON 对象或数组";return;
        }
        mutate(()=>{
          const start=rows.length;
          for(const row of incoming)addRow(model,collectionPath,row);
          trackInsertion(model,start,incoming.length);
        });
        setDraftFilter("draft");
      }}/>
    </div>;
  }

  function handleDeleteRow(rowIndex: number, rowId: string | null = null) {
    setPendingDeleteRow(rowIndex);
    setPendingDeleteRowId(rowId);
  }

  function confirmDeleteRow() {
    if (!model || pendingDeleteRow == null) return;
    const pendingRowId = pendingDeleteRowId ?? collectionStore?.rowViews[pendingDeleteRow]?.rowId ?? null;
    mutate(() => {
      if (pendingRowId && documentStore) {
        deleteRowByRowId({ model, store: documentStore, collectionPath, rowId: pendingRowId });
      } else {
        deleteRow(model, collectionPath, pendingDeleteRow);
      }
      const nextSelectedRowIndex = rows.length <= 1 ? null : Math.min(pendingDeleteRow, rows.length - 2);
      setSelectedSourceRow(nextSelectedRowIndex, pendingRowId);
    });
    setPendingDeleteRow(null);
    setPendingDeleteRowId(null);
  }

  function handleAddField() {
    setNewFieldName("");
    setNewFieldType("Text");
    setNewFieldApplyAll(false);
    setAddFieldOpen(true);
  }

  function confirmAddField() {
    if (!model || selectedSourceRowIndex == null || !newFieldName.trim()) return;
    const fieldName = newFieldName.trim();
    if (isDerivedField(fieldName, projectionContext)) { setStatus("生成字段名称已被只读投影占用"); return; }
    const currentSelectedRowId = selectedRowId;
    mutate(() => {
      if (currentSelectedRowId && documentStore) {
        addFieldByRowId({
          model,
          store: documentStore,
          collectionPath,
          rowId: currentSelectedRowId,
          fieldName,
          value: defaultEmptyValue(newFieldType),
          applyToAll: newFieldApplyAll,
        });
        return;
      }
      addField(model, collectionPath, selectedSourceRowIndex, fieldName, defaultEmptyValue(newFieldType), newFieldApplyAll);
    });
    if (selectedPath && (newFieldType === "Text" || newFieldType === "Checkbox" || newFieldType === "Select" || newFieldType === "Document")) {
      mutateViewConfig((draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        current.type = newFieldType as RealFieldType;
      });
    }
    setAddFieldOpen(false);
  }

  function handleDeleteField(fieldName: string) {
    if (isDerivedField(fieldName, projectionContext)) return;
    setPendingDeleteField(fieldName);
  }

  function confirmDeleteField() {
    if (!model || !pendingDeleteField) return;
    mutate(() => deleteField(model, collectionPath, pendingDeleteField));
    setPendingDeleteField(null);
  }

  function handleResetView() {
    if (!selectedPath || !activeViewLayoutId) return;
    setToolbarQueryOverride(null);
    updatePageContextQuery(window.localStorage, activeProjectId, {
      path: selectedPath,
      collectionPath,
      viewId: activeViewLayoutId,
      query: activeView?.query ?? "",
      fallbackQuery: activeView?.query ?? "",
    });
    if (mutateSelectedViewProfile((draft) => {
      const result = resetViewLayoutState({
        mode: "profile",
        path: selectedPath,
        collectionPath,
        viewId: activeViewLayoutId,
        profile: draft,
        localState: null,
      });
      draft.sidebarWidth = result.profile.sidebarWidth;
      draft.detailPanelWidth = result.profile.detailPanelWidth;
      draft.detailDocumentPanelOpen = result.profile.detailDocumentPanelOpen;
      draft.detailDocumentPanelWidth = result.profile.detailDocumentPanelWidth;
      draft.fileOrder = result.profile.fileOrder;
      draft.sidebarTree = result.profile.sidebarTree;
      draft.lastActiveViews = result.profile.lastActiveViews;
      draft.viewDrafts = result.profile.viewDrafts;
      draft.viewOrderDrafts = result.profile.viewOrderDrafts;
      draft.viewLayouts = result.profile.viewLayouts;
      draft.collections = result.profile.collections;
      if (result.profile.appearance) draft.appearance = result.profile.appearance;
      setSidebarWidth(defaultSidebarWidth);
      setDetailPanelWidth(defaultDetailPanelWidth);
      setDetailDocumentPanelOpen(false);
      setDetailDocumentPanelWidth(defaultDetailDocumentPanelWidth);
    })) return;
    writeLocalViewState({
      path: selectedPath,
      collectionPath,
      viewId: activeViewLayoutId,
      state: emptyLocalViewState(),
      localStorage: window.localStorage,
    });
    setSidebarWidth(readSidebarWidth());
    setDetailPanelWidth(readDetailPanelWidth());
    setDetailDocumentPanelOpen(readDetailDocumentPanelOpen());
    setDetailDocumentPanelWidth(readDetailDocumentPanelWidth());
    bumpLayoutRevision((value) => value + 1);
    bumpTableRevision((value) => value + 1);
  }

  function updateSharedViewDraftState(next: SharedViewDraftState) {
    if (replaceSharedViewDraftStateAndPersist(next)) return;
    setLocalSharedViewDrafts(next);
    writeLocalSharedViewDrafts(window.localStorage, next);
    setViewDraftDirty(hasSharedDrafts(next));
  }

  function currentSharedViewDraftState(): SharedViewDraftState {
    return selectedViewProfileName ? selectedViewProfileRef.current : localSharedViewDrafts;
  }

  function handleSelectSharedView(viewId: string) {
    if (commandSaving || !activeCollectionKey) return;
    const current = currentSharedViewDraftState();
    const parentGroupId = resolvedCollectionViews.parentGroupIdByViewId?.[viewId] ?? null;
    const nextLastActiveViewIdByGroupId = parentGroupId
      ? { ...projectPageContext.lastActiveViewIdByGroupId, [parentGroupId]: viewId }
      : { ...projectPageContext.lastActiveViewIdByGroupId };
    updateSharedViewDraftState({
      lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: viewId },
      viewDrafts: { ...current.viewDrafts },
      viewOrderDrafts: { ...current.viewOrderDrafts },
      structureDrafts: { ...current.structureDrafts },
    });
    updatePageContextViewGrouping(window.localStorage, activeProjectId, {
      expandedGroupId: parentGroupId,
      lastActiveViewIdByGroupId: nextLastActiveViewIdByGroupId,
    });
    setSelectedSourceRow(0);
    setDetailOpen(false);
  }

  async function handleCreateSharedView() {
    if (commandSaving || !activeCollectionKey || !activeSharedView || !activeView) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const result = createSharedViewConfig(sharedViewsConfig, activeCollectionKey, activeSharedView.id, activeView);
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      const current = currentSharedViewDraftState();
      updateSharedViewDraftState({
        lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: result.view.id },
        viewDrafts: { ...current.viewDrafts },
        viewOrderDrafts: { ...current.viewOrderDrafts },
        structureDrafts: { ...current.structureDrafts },
      });
      setStatus("已创建团队共享视图");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleDuplicateSharedView(viewId: string) {
    if (commandSaving || !activeCollectionKey || !selectedPath) return;
    const sourceView = orderedCollectionViews.find((view: CollectionView) => view.id === viewId);
    if (!sourceView) return;
    const draft = draftSource.viewDrafts?.[activeCollectionKey]?.[viewId];
    const snapshot = mergeSharedViewWithDraft(sourceView, draft) as CollectionView;
    const duplicateNameBase = `${snapshot.name} 副本`.trim();
    setCommandSaving(true);
    setStatus("");
    try {
      const result = createSharedViewConfig(sharedViewsConfig, activeCollectionKey, viewId, snapshot, {
        nameBase: duplicateNameBase,
      });
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      if (selectedViewProfileName) {
        mutateSelectedViewProfile((draftProfile) => {
          const copyResult = copyViewLayoutState({
            mode: "profile",
            path: selectedPath,
            collectionPath,
            sourceViewId: viewId,
            targetViewId: result.view.id,
            profile: draftProfile,
            localStorage: null,
          });
          draftProfile.viewLayouts = copyResult.profile.viewLayouts;
          draftProfile.collections = copyResult.profile.collections;
        });
      } else {
        copyViewLayoutState({
          mode: "local",
          path: selectedPath,
          collectionPath,
          sourceViewId: viewId,
          targetViewId: result.view.id,
          profile: null,
          localStorage: window.localStorage,
        });
      }
      const current = currentSharedViewDraftState();
      const nextViewOrderDrafts = { ...current.viewOrderDrafts };
      if (nextViewOrderDrafts[activeCollectionKey]?.length) {
        nextViewOrderDrafts[activeCollectionKey] = insertViewIdAfter(
          orderedCollectionViews.map((view: CollectionView) => view.id),
          viewId,
          result.view.id,
        );
      }
      updateSharedViewDraftState({
        lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: result.view.id },
        viewDrafts: { ...current.viewDrafts },
        viewOrderDrafts: nextViewOrderDrafts,
        structureDrafts: { ...current.structureDrafts },
      });
      setStatus("已创建团队共享视图副本");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleDuplicateSharedViewGroup(groupId: string) {
    if (commandSaving || !activeCollectionKey || !selectedPath) return;
    const sourceGroup = resolvedCollectionViews.topLevelItems.find((item) => item.kind === "group" && item.id === groupId);
    if (!sourceGroup || sourceGroup.kind !== "group" || sourceGroup.views.length === 0) return;
    const current = currentSharedViewDraftState();
    const currentCollectionDrafts = current.viewDrafts?.[activeCollectionKey] ?? {};
    const resolvedGroupSnapshot = {
      kind: "group" as const,
      id: sourceGroup.id,
      name: sourceGroup.name,
      icon: sourceGroup.icon,
      views: sourceGroup.views.map((item) => ({
        ...item,
        view: mergeSharedViewWithDraft(item.view, currentCollectionDrafts[item.view.id]) as CollectionView,
      })),
    };
    setCommandSaving(true);
    setStatus("");
    try {
      const result = duplicateViewGroupConfig({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        groupId,
        resolvedTopLevelItems: resolvedCollectionViews.topLevelItems,
        resolvedGroupSnapshot,
      });
      if (!result.group || !result.firstViewId) {
        setStatus("无法复制当前视图组");
        return;
      }
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);

      const duplicatedViewDraftsById: Record<string, Partial<CollectionView>> = {};
      for (const [sourceViewId, targetViewId] of Object.entries(result.sourceToTargetViewIdMap)) {
        const sourceDraft = currentCollectionDrafts[sourceViewId];
        if (!sourceDraft) continue;
        duplicatedViewDraftsById[targetViewId] = structuredClone(sourceDraft) as Partial<CollectionView>;
      }
      updateSharedViewDraftState({
        lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: result.firstViewId },
        viewDrafts: {
          ...current.viewDrafts,
          [activeCollectionKey]: {
            ...(current.viewDrafts?.[activeCollectionKey] ?? {}),
            ...duplicatedViewDraftsById,
          },
        },
        viewOrderDrafts: { ...current.viewOrderDrafts },
        structureDrafts: { ...current.structureDrafts },
      });

      let layoutCopyFailed = false;
      try {
        if (selectedViewProfileName) {
          mutateSelectedViewProfile((draftProfile) => {
            let nextProfile = draftProfile;
            for (const [sourceViewId, targetViewId] of Object.entries(result.sourceToTargetViewIdMap)) {
              const copyResult = copyViewLayoutState({
                mode: "profile",
                path: selectedPath,
                collectionPath,
                sourceViewId,
                targetViewId,
                profile: nextProfile,
                localStorage: null,
              });
              nextProfile = copyResult.profile;
            }
            draftProfile.viewLayouts = nextProfile.viewLayouts;
            draftProfile.collections = nextProfile.collections;
          });
        } else {
          for (const [sourceViewId, targetViewId] of Object.entries(result.sourceToTargetViewIdMap)) {
            copyViewLayoutState({
              mode: "local",
              path: selectedPath,
              collectionPath,
              sourceViewId,
              targetViewId,
              profile: null,
              localStorage: window.localStorage,
            });
          }
        }
      } catch {
        layoutCopyFailed = true;
      }

      updatePageContextViewGrouping(window.localStorage, activeProjectId, {
        expandedGroupId: result.group.id,
        lastActiveViewIdByGroupId: {
          ...projectPageContext.lastActiveViewIdByGroupId,
          [result.group.id]: result.firstViewId,
        },
      });
      setSelectedSourceRow(0);
      setDetailOpen(false);
      setStatus(layoutCopyFailed ? "视图组已复制，但部分布局复制失败" : "已复制视图组");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleRenameSharedView(viewId: string, name: string) {
    if (commandSaving || !activeCollectionKey) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const nextConfig = renameSharedViewConfig(sharedViewsConfig, activeCollectionKey, viewId, name) as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      setStatus("已重命名团队共享视图");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleUpdateSharedViewIcon(viewId: string, icon: SharedViewIconId) {
    if (commandSaving || !activeCollectionKey) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const nextConfig = updateSharedViewIconConfig(sharedViewsConfig, activeCollectionKey, viewId, icon) as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      setStatus("已更新团队共享视图图标");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  function handleToggleFavoriteSharedViewIcon(icon: SharedViewIconId) {
    if (!selectedViewProfileName) return;
    mutateSelectedViewProfile((draft) => {
      const current = new Set(draft.favoriteSharedViewIconIds ?? []);
      if (current.has(icon)) {
        current.delete(icon);
      } else {
        current.add(icon);
      }
      draft.favoriteSharedViewIconIds = [...current];
    });
  }

  async function handleDeleteSharedView(viewId: string) {
    if (commandSaving || !activeCollectionKey || !selectedPath) return;
    const current = currentSharedViewDraftState();
    const result = deleteSharedViewConfig(sharedViewsConfig, current, activeCollectionKey, viewId);
    if (!result.deleted) {
      setStatus("至少需要保留一个团队共享视图");
      return;
    }
    setCommandSaving(true);
    setStatus("");
    try {
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      if (mutateSelectedViewProfile((draft) => {
        const collectionLayouts = draft.viewLayouts?.[activeCollectionKey];
        if (collectionLayouts) {
          delete collectionLayouts[viewId];
          if (Object.keys(collectionLayouts).length === 0) delete draft.viewLayouts[activeCollectionKey];
        }
        if (draft.collections?.[activeCollectionKey] && draft.lastActiveViews?.[activeCollectionKey] === viewId) {
          delete draft.collections[activeCollectionKey];
        }
      })) {
        // profile mode handled above
      } else {
        deleteLocalViewState({
          path: selectedPath,
          collectionPath,
          viewId,
          localStorage: window.localStorage,
        });
      }
      updateSharedViewDraftState(result.draftState);
      setSelectedSourceRow(0);
      setDetailOpen(false);
      setStatus("已删除团队共享视图");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  function handleReorderSharedViews(operation: ViewTabReorderOperation) {
    if (commandSaving || !activeCollectionKey) return;
    if (isPersonalSharedViewMode) {
      const directDraftState = draftSharedViewStructure({
        draftState: currentSharedViewDraftState(),
        collectionKey: activeCollectionKey,
        topLevelItems: resolvedCollectionViews.topLevelItems,
        operation,
      });
      void enqueueSharedViewDirectSave((currentConfig) => {
        const structureDrafts = directDraftState.structureDrafts as NonNullable<SharedViewDraftState["structureDrafts"]> | undefined;
        const structureDraft = structureDrafts?.[activeCollectionKey];
        return structureDraft?.items?.length
          ? applyStructureDraftToConfig(currentConfig, activeCollectionKey, structureDraft) as SharedViewsConfig
          : currentConfig;
      }, directDraftState);
      return;
    }
    const next = draftSharedViewStructure({
      draftState: currentSharedViewDraftState(),
      collectionKey: activeCollectionKey,
      topLevelItems: resolvedCollectionViews.topLevelItems,
      operation,
    });
    updateSharedViewDraftState(next);
    const previousGroupId = "sourceViewId" in operation
      ? resolvedCollectionViews.parentGroupIdByViewId?.[operation.sourceViewId] ?? null
      : null;
    const previousGroupItem = previousGroupId
      ? resolvedCollectionViews.topLevelItems.find((item) => item.kind === "group" && item.id === previousGroupId)
      : null;
    const previousGroupViews = previousGroupItem?.kind === "group" ? previousGroupItem.views : [];
    const nextLastActiveViewIdByGroupId = { ...projectPageContext.lastActiveViewIdByGroupId };
    if ("sourceViewId" in operation && previousGroupId && nextLastActiveViewIdByGroupId[previousGroupId] === operation.sourceViewId) {
      delete nextLastActiveViewIdByGroupId[previousGroupId];
    }
    if (operation.type === "group") {
      nextLastActiveViewIdByGroupId[operation.groupId] = operation.sourceViewId;
    }
    updatePageContextViewGrouping(window.localStorage, activeProjectId, {
      expandedGroupId: operation.type === "group"
        ? operation.groupId
        : previousGroupId && previousGroupViews.length === 1 && projectPageContext.expandedGroupId === previousGroupId
          ? null
          : "sourceViewId" in operation && activeSharedView?.id === operation.sourceViewId
            ? null
            : projectPageContext.expandedGroupId,
      lastActiveViewIdByGroupId: nextLastActiveViewIdByGroupId,
    });
  }

  function handleResetSharedViewDraft() {
    if (commandSaving || !activeCollectionKey || !activeSharedView) return;
    setSharedViewDirectSavePending(false);
    sharedViewDirectSaveRetryRef.current = null;
    setStatus("");
    if (mutateSelectedViewProfile((draft) => {
      const result = resetActiveSharedViewDraft(draft, activeCollectionKey, activeSharedView.id);
      draft.lastActiveViews = result.draftState.lastActiveViews;
      draft.viewDrafts = result.draftState.viewDrafts;
      draft.viewOrderDrafts = result.draftState.viewOrderDrafts;
      draft.structureDrafts = result.draftState.structureDrafts;
      setViewDraftDirty(result.dirty);
    })) return;
    setLocalSharedViewDrafts((current) => {
      const result = resetActiveSharedViewDraft(current, activeCollectionKey, activeSharedView.id);
      writeLocalSharedViewDrafts(window.localStorage, result.draftState);
      setViewDraftDirty(result.dirty);
      return result.draftState;
    });
  }

  async function handleCreateTopLevelSharedView() {
    await handleCreateSharedView();
  }

  async function handleCreateSharedViewGroup() {
    if (commandSaving || !activeCollectionKey || !activeSharedView || !activeView) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const result = createViewGroupConfig({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        activeViewId: activeSharedView.id,
        activeViewSnapshot: activeView,
      });
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      const current = currentSharedViewDraftState();
      updateSharedViewDraftState({
        lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: result.view.id },
        viewDrafts: { ...current.viewDrafts },
        viewOrderDrafts: { ...current.viewOrderDrafts },
        structureDrafts: { ...current.structureDrafts },
      });
      updatePageContextViewGrouping(window.localStorage, activeProjectId, {
        expandedGroupId: result.group.id,
        lastActiveViewIdByGroupId: {
          ...projectPageContext.lastActiveViewIdByGroupId,
          [result.group.id]: result.view.id,
        },
      });
      setStatus("已创建视图组");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleCreateSharedViewInGroup(groupId: string) {
    if (commandSaving || !activeCollectionKey || !activeView) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const result = createViewInGroupConfig({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        groupId,
        activeViewSnapshot: activeView,
      });
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      const current = currentSharedViewDraftState();
      updateSharedViewDraftState({
        lastActiveViews: { ...current.lastActiveViews, [activeCollectionKey]: result.view.id },
        viewDrafts: { ...current.viewDrafts },
        viewOrderDrafts: { ...current.viewOrderDrafts },
        structureDrafts: { ...current.structureDrafts },
      });
      updatePageContextViewGrouping(window.localStorage, activeProjectId, {
        expandedGroupId: groupId,
        lastActiveViewIdByGroupId: {
          ...projectPageContext.lastActiveViewIdByGroupId,
          [groupId]: result.view.id,
        },
      });
      setStatus("已在组内创建视图");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleRenameSharedViewGroup(groupId: string, name: string) {
    if (commandSaving || !activeCollectionKey) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const nextConfig = renameViewGroupConfig({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        groupId,
        name,
      }) as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      setStatus("已重命名视图组");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleDeleteSharedViewGroup(groupId: string) {
    if (commandSaving || !activeCollectionKey) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const nextConfig = deleteViewGroupConfig({
        sharedViewsConfig,
        collectionKey: activeCollectionKey,
        groupId,
      }) as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      const nextLastActiveViewIdByGroupId = { ...projectPageContext.lastActiveViewIdByGroupId };
      delete nextLastActiveViewIdByGroupId[groupId];
      updatePageContextViewGrouping(window.localStorage, activeProjectId, {
        expandedGroupId: projectPageContext.expandedGroupId === groupId ? null : projectPageContext.expandedGroupId,
        lastActiveViewIdByGroupId: nextLastActiveViewIdByGroupId,
      });
      setStatus("已删除视图组");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  function handleCommitSelectOptionFieldDraftByRowId(rowId: string, fieldName: string, patch: OptionFieldDraftCommit) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!model || !documentStore) return;
    const needsDataMutation = patch.valueChanged || patch.renamedOptions.length > 0 || patch.deletedOptionValues.length > 0;
    const needsViewConfigMutation = patch.optionsChanged || patch.orderChanged;
    validationInvalidationRef.current = !needsViewConfigMutation && needsDataMutation
      ? (
        patch.renamedOptions.length === 0 && patch.deletedOptionValues.length === 0
          ? resolveValidationInvalidation(fieldName, rowId, null)
          : { type: "field", fieldName }
      )
      : { type: "full" };
    mutateOptionFieldTransaction({
      mutateData: needsDataMutation ? () => {
        const rows = getRows(model, collectionPath) as DataRecord[];
        for (const rename of patch.renamedOptions) {
          renameSingleSelectOptionInRows(rows, fieldName, rename.previousValue, rename.nextValue);
        }
        for (const optionValue of patch.deletedOptionValues) {
          removeSingleSelectOptionFromRows(rows, fieldName, optionValue);
        }
        setCellValueByRowId({ model, store: documentStore, collectionPath, rowId, fieldName, value: patch.nextSelectedValues[0] ?? null });
      } : undefined,
      mutateViewConfigDraft: needsViewConfigMutation ? (draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        draft.fields[key] = {
          ...current,
          selectOptions: buildOptionConfigFromOptions(patch.nextOptions) as typeof current.selectOptions,
        };
      } : undefined,
    });
  }

  function handleCommitMultiSelectOptionFieldDraftByRowId(rowId: string, fieldName: string, patch: OptionFieldDraftCommit) {
    if (isDerivedField(fieldName, projectionContext)) return;
    if (!model || !documentStore) return;
    const needsDataMutation = patch.valueChanged || patch.renamedOptions.length > 0 || patch.deletedOptionValues.length > 0;
    const needsViewConfigMutation = patch.optionsChanged || patch.orderChanged;
    validationInvalidationRef.current = !needsViewConfigMutation && needsDataMutation
      ? (
        patch.renamedOptions.length === 0 && patch.deletedOptionValues.length === 0
          ? resolveValidationInvalidation(fieldName, rowId, null)
          : { type: "field", fieldName }
      )
      : { type: "full" };
    mutateOptionFieldTransaction({
      mutateData: needsDataMutation ? () => {
        const rows = getRows(model, collectionPath) as DataRecord[];
        for (const rename of patch.renamedOptions) {
          renameMultiSelectOptionInRows(rows, fieldName, rename.previousValue, rename.nextValue);
        }
        for (const optionValue of patch.deletedOptionValues) {
          removeMultiSelectOptionFromRows(rows, fieldName, optionValue);
        }
        setCellValueByRowId({ model, store: documentStore, collectionPath, rowId, fieldName, value: patch.nextSelectedValues });
      } : undefined,
      mutateViewConfigDraft: needsViewConfigMutation ? (draft) => {
        const key = fieldViewConfigKey(selectedPath, collectionPath, fieldName);
        if (!key) return;
        const current = ensureFieldViewConfig(draft, key);
        draft.fields[key] = {
          ...current,
          multiSelectOptions: buildOptionConfigFromOptions(patch.nextOptions) as typeof current.multiSelectOptions,
        };
      } : undefined,
    });
  }

  function handleTableCommitMultiSelectOptionFieldDraft(
    rowIndex: number,
    rowId: string | null,
    fieldName: string,
    patch: OptionFieldDraftCommit,
  ) {
    if (rowId) {
      handleCommitMultiSelectOptionFieldDraftByRowId(rowId, fieldName, patch);
      return;
    }
    handleCommitMultiSelectOptionFieldDraft(rowIndex, fieldName, patch);
  }

  async function handleSaveViewForEveryone() {
    if (commandSaving || !activeCollectionKey || !activeSharedView) return;
    const current = currentSharedViewDraftState();
    if (!hasViewDraft(current, activeCollectionKey, activeSharedView.id)) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const result = saveSharedViewDraftsToConfig(sharedViewsConfig, current, activeCollectionKey, activeSharedView.id);
      const nextConfig = result.config as SharedViewsConfig;
      await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
      updateSharedViewDraftState(result.draftState);
      setStatus("已保存当前团队共享视图");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function publishCurrentSharedDraftsForModeSwitch() {
    const current = currentSharedViewDraftState();
    const collectionKeys = collectDraftCollectionKeys(current);
    if (!collectionKeys.length) return;
    let nextConfig = sharedViewsConfig;
    let nextDraftState = current;
    for (const collectionKey of collectionKeys) {
      const activeViewId = nextDraftState.lastActiveViews?.[collectionKey]
        ?? (collectionKey === activeCollectionKey ? activeSharedView?.id ?? null : null);
      if (!activeViewId) continue;
      const result = saveSharedViewDraftsToConfig(nextConfig, nextDraftState, collectionKey, activeViewId);
      nextConfig = result.config as SharedViewsConfig;
      nextDraftState = clearCollectionSharedDrafts(nextDraftState, collectionKey);
    }
    await saveSharedViews(nextConfig, activeProjectId);
      commitSharedViewsConfig(nextConfig);
    updateSharedViewDraftState(nextDraftState);
  }

  async function handleChangeSharedViewCollaborationMode(mode: "team" | "personal") {
    if (!selectedViewProfileName) return;
    const currentMode = resolveSharedViewCollaborationMode(selectedViewProfileName, selectedViewProfileRef.current);
    if (mode === currentMode) return;
    setCommandSaving(true);
    setStatus("");
    try {
      if (mode === "personal") {
        await publishCurrentSharedDraftsForModeSwitch();
      }
      const nextProfile = mutateSelectedViewProfile((draft) => {
        draft.sharedViewCollaborationMode = mode;
      });
      if (!nextProfile) return;
      await commitProfileSave(selectedViewProfileName, nextProfile);
      setSelectedViewProfile(nextProfile);
      selectedViewProfileRef.current = nextProfile;
      setStatus(mode === "personal" ? "已切换到个人模式" : "已切换到团队模式");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  function handleRetrySharedViewDirectSave() {
    if (!sharedViewDirectSaveRetryRef.current) return;
    void sharedViewDirectSaveRetryRef.current().catch((error) => {
      setStatus("共享视图自动保存失败");
    });
  }

  function shouldInterceptPrimaryKeySync(currentDataDirty: boolean, force = false) {
    return shouldInterceptPrimaryKeySyncPlan(primaryKeySyncPlanRef.current, currentDataDirty, force);
  }

  function shouldInterceptPrimaryKeySyncPlan(plan: PrimaryKeySyncPlan | null, currentDataDirty: boolean, _force = false) {
    return Boolean(
      currentDataDirty
      && plan
      && plan.oldValue !== plan.newValue
      && (plan.rewrites.length > 0 || plan.blockingIssues.length > 0),
    );
  }

  async function resolvePrimaryKeySyncPlanForFlush(
    currentModel: DocumentModel,
    currentSelectedPath: string,
    currentViewConfig: ViewConfig,
  ) {
    const currentCollectionPath = collectionPathRef.current;
    const currentSelectedRowId = selectedRowIdRef.current;
    const store = documentStoreRef.current?.collections.get(currentCollectionPath) ?? null;
    const currentSelectedSourceRowIndex = currentSelectedRowId && store?.sourceIndexByRowId.has(currentSelectedRowId)
      ? store.sourceIndexByRowId.get(currentSelectedRowId)!
      : selectedSourceRowIndexRef.current;
    const currentTitleField = titleFieldRef.current;
    const currentRows = getRows(currentModel, currentCollectionPath) as DataRecord[];
    const currentSelectedRow = currentSelectedSourceRowIndex == null ? null : (currentRows[currentSelectedSourceRowIndex] ?? null);
    const nextState = await buildMaintenanceLookupState({
      selectedPath: currentSelectedPath,
      collectionPath: currentCollectionPath,
      selectedRow: currentSelectedRow,
      selectedSourceRowIndex: currentSelectedSourceRowIndex,
      selectedRowLabel: getRecordTitle(currentSelectedRow, currentTitleField ? [currentTitleField] : [], currentSelectedSourceRowIndex ?? null),
      model: currentModel,
      rows: currentRows,
      savedRoot: savedDocumentRootRef.current,
      viewConfig: currentViewConfig,
      activeProjectId: activeProjectIdRef.current,
      loadDocument: (path) => loadDocument(path, activeProjectIdRef.current, {fresh:true}),
    });
    setRelationBacklinks(nextState.relationBacklinks);
    setPrimaryKeyImpacts(nextState.primaryKeyImpacts);
    setPrimaryKeySyncPlan(nextState.primaryKeySyncPlan);
    primaryKeySyncPlanRef.current = nextState.primaryKeySyncPlan;
    return nextState.primaryKeySyncPlan;
  }

  async function flushAutosaveTargets(_reason: string, dirtyDomains: AutosaveDomain[]) {
    if (pendingReference.current) {
      if (_reason!=='flush') return {outcome:"deferred"} as const;
      flushActiveTextEditorDraft();
      if (pendingReference.current) return {outcome:"deferred"} as const;
    }
    if (missingCurrentProjectRef.current) return { outcome: "deferred" } as const;
    const currentModel = modelRef.current;
    const currentSelectedPath = selectedPathRef.current;
    const currentDataDirty = dataDirtyRef.current;
    const currentViewConfig = viewConfigRef.current;
    const currentViewConfigDirty = viewConfigDirtyRef.current;
    const currentProfileDirty = profileDirtyRef.current;
    const currentProfileName = selectedViewProfileNameRef.current;
    const currentProjectId = activeProjectIdRef.current;
    const currentProfile = selectedViewProfileRef.current;
    const revisions = { ...saveRevisionRef.current };
    const epoch = saveScopeEpochRef.current;
    let currentPrimaryKeySyncPlan = primaryKeySyncPlanRef.current;
    if (!dirtyDomains.length) return { outcome: "idle" } as const;
    if (commandSavingRef.current || closingRef.current || rebuildingRef.current || restartingRef.current) return { outcome: "deferred" } as const;
    if (currentDataDirty && currentModel && currentSelectedPath && !currentPrimaryKeySyncPlan && !referenceChanges.current.incremental) {
      currentPrimaryKeySyncPlan = await resolvePrimaryKeySyncPlanForFlush(currentModel, currentSelectedPath, currentViewConfig);
    }
    if (currentDataDirty && currentModel && currentSelectedPath && shouldInterceptPrimaryKeySyncPlan(currentPrimaryKeySyncPlan, currentDataDirty, false)) {
      if (currentPrimaryKeySyncPlan?.blockingIssues.length) {
        const blockingMessage = describePrimaryKeySyncBlockingIssues(currentPrimaryKeySyncPlan);
        setStatus(blockingMessage);
        return {
          outcome: "blocked-confirmation",
          reason: "primary-key-blocking",
          message: blockingMessage,
        } as const;
      }
      setStatus("");
      try {
        const snapshot = await buildPrimaryKeySyncSaveSnapshot({
          plan: currentPrimaryKeySyncPlan!,
          currentModel,
          currentPath: currentSelectedPath,
          loadDocument: (path) => loadDocument(path, activeProjectIdRef.current),
        });
        primaryKeySyncSnapshotRef.current = snapshot;
        setPrimaryKeySyncResult(null);
        setPrimaryKeySyncDialogOpen(true);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : String(error));
        throw error;
      }
      return {
        outcome: "blocked-confirmation",
        reason: "primary-key-confirmation",
        message: "当前改动需要先确认主键同步影响。",
      } as const;
    }
    let savingDomain: AutosaveDomain = "document";
    autosaveInFlightRef.current = true;
    setStatus("");
    try {
      if (dirtyDomains.includes("document") && currentDataDirty && currentModel && currentSelectedPath) {
        savingDomain = "document";
        const delta=referenceChanges.current.snapshot(savedDocumentRootRef.current);
        const rootSnapshot = delta?.root ?? cloneDataRoot(currentModel.root);
        const targets=referenceTargets.current;
        const references=Object.keys(targets).length ? {targets,edits:delta?.patches} : undefined;
        const saveResult = await saveDocument(currentSelectedPath, rootSnapshot, currentProjectId, currentModel.documentEtag,undefined,references);
        if (saveResult.documentEtag) currentModel.documentEtag = saveResult.documentEtag;
        if (currentProjectId === activeProjectIdRef.current && currentSelectedPath === selectedPathRef.current && currentModel === modelRef.current && epoch === saveScopeEpochRef.current) {
          savedDocumentRootRef.current = rootSnapshot;
          if (references && !delta) {
            void refreshReferenceTargets(currentSelectedPath,currentProjectId).catch(()=>setStatus('候选刷新失败，请重新打开文件'));
          }
          if (revisions.document === saveRevisionRef.current.document && !pendingReference.current) {
            referenceChanges.current.reset();
            if(references) window.dispatchEvent(new CustomEvent('inline-reference-receipt',{detail:saveResult.pendingReferences?'草稿已保存':'已保存'}));
            if(references) setStatus(saveResult.pendingReferences?'草稿已保存，请处理待绑定引用':'正文已保存');
            dataDirtyRef.current = false;
            setDataDirty(false);
          }
        }
      }
      if (dirtyDomains.includes("project-config") && currentViewConfigDirty) {
        savingDomain = "project-config";
        await saveViewConfig(currentViewConfig, currentProjectId);
        if (currentProjectId === activeProjectIdRef.current && epoch === saveScopeEpochRef.current && revisions["project-config"] === saveRevisionRef.current["project-config"]) {
          viewConfigDirtyRef.current = false;
          setViewConfigDirty(false);
        }
      }
      if (dirtyDomains.includes("profile") && currentProfileDirty && currentProfileName) {
        savingDomain = "profile";
        await commitProfileSave(currentProfileName, currentProfile, currentProjectId, revisions.profile, epoch);
      }
      return { outcome: "saved" } as const;
    } catch (error) {
      if (currentProjectId === activeProjectIdRef.current && epoch === saveScopeEpochRef.current) {
        if (savingDomain==='document' && revisions.document===saveRevisionRef.current.document)
          window.dispatchEvent(new CustomEvent('inline-reference-receipt',{detail:'保存失败'}));
        if (currentSelectedPath && (error as {code?:string}).code==='INLINE_REFERENCE_STALE') {
          await refreshReferenceTargets(currentSelectedPath,currentProjectId,true);
        }
        const label = savingDomain === "profile" ? "视图设置" : savingDomain === "project-config" ? "项目配置" : "数据内容";
        setStatus(label + "保存失败：" + (error instanceof Error ? error.message : String(error)));
      }
      throw error;
    } finally {
      autosaveInFlightRef.current = false;
    }
  }

  async function persistChanges(forcePrimaryKeySync = false) {
    const currentDataDirty = dataDirtyRef.current;
    if (forcePrimaryKeySync && currentDataDirty && shouldInterceptPrimaryKeySync(currentDataDirty, true)) {
      if (primaryKeySyncPlan?.blockingIssues.length) {
        setStatus(describePrimaryKeySyncBlockingIssues(primaryKeySyncPlan));
        return;
      }
      const currentModel = modelRef.current;
      const currentSelectedPath = selectedPathRef.current;
      if (!currentModel || !currentSelectedPath || commandSaving || closing || rebuilding || restarting) return;
      setCommandSaving(true);
      setStatus("");
      try {
        const snapshot = await buildPrimaryKeySyncSaveSnapshot({
          plan: primaryKeySyncPlan!,
          currentModel,
          currentPath: currentSelectedPath,
          loadDocument: (path) => loadDocument(path, activeProjectIdRef.current),
        });
        primaryKeySyncSnapshotRef.current = snapshot;
        setPrimaryKeySyncResult(null);
        setPrimaryKeySyncDialogOpen(true);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : String(error));
      } finally {
        setCommandSaving(false);
      }
      return;
    }
    flushActiveTextEditorDraft();
    await saveCoordinator.flush("flush");
  }

  async function confirmPrimaryKeySyncSave() {
    const snapshot = primaryKeySyncSnapshotRef.current;
    const currentSelectedPath = selectedPathRef.current;
    if (!snapshot || !currentSelectedPath) return;
    setCommandSaving(true);
    setStatus("");
    try {
      const stableFiles=new Set(inlineTemplateSource?.templates.flatMap(t=>t.referenceFiles??[]));
      if(snapshot.pendingSaves.some(item=>stableFiles.has(item.path))){
        setPrimaryKeySyncDialogOpen(false);
        setStatus('主键同步涉及稳定引用，已在写入前停止。请保留原 ID，单独核对引用影响。');
        return;
      }
      const result = await saveDocuments(snapshot.pendingSaves, activeProjectId);
      setPrimaryKeySyncResult(result);
      if (!result.ok) {
        setStatus(describePrimaryKeySyncSaveResult(result));
        return;
      }
      if (viewConfigDirtyRef.current) await saveViewConfig(viewConfigRef.current, activeProjectId);
      if (profileDirtyRef.current && selectedViewProfileNameRef.current) {
        await commitProfileSave(selectedViewProfileNameRef.current, selectedViewProfileRef.current, activeProjectId);
      } else {
        await flushPendingProfileSave();
      }
      savedDocumentRootRef.current = cloneDataRoot(snapshot.pendingSaves[0]?.root ?? null);
      dataDirtyRef.current = false;
      viewConfigDirtyRef.current = false;
      setDataDirty(false);
      setViewConfigDirty(false);
      setPrimaryKeySyncDialogOpen(false);
      primaryKeySyncSnapshotRef.current = null;
      setAutosaveState("idle");
      setStatus(`已同步更新 ${snapshot.plan.rewrites.length} 条关联引用。`);
      await openDocumentAt(currentSelectedPath, collectionPath, selectedSourceRowIndex ?? undefined, detailOpen, activeProjectId, selectedRowId ?? undefined);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
    } finally {
      setCommandSaving(false);
    }
  }

  async function handleCloseServer() {
    if (closing || commandSaving || rebuilding || restarting) return;
    const closeConfirmMessage = globalDirty
      ? "确认关闭服务？当前有未保存更改，关闭后这些更改会丢失。"
      : "确认关闭服务？关闭后需要重新打开才能继续使用编辑器。";
    if (!window.confirm(closeConfirmMessage)) return;
    setClosing(true);
    setStatus("");
    try {
      flushActiveTextEditorDraft();
      await saveCoordinator.flush("flush");
      manualClosedRef.current = true;
      await shutdownServer();
      autoRecoverAttemptedRef.current = false;
      setServiceLifecycleState("closed");
    } catch (error) {
      manualClosedRef.current = false;
      setStatus(error instanceof Error ? error.message : String(error));
      setClosing(false);
    }
  }

  async function handleRefreshBuild() {
    if (rebuilding || restarting || closing || commandSaving) return;
    if (globalDirty && !window.confirm("有未保存更改，刷新构建会丢失这些更改。是否继续刷新构建？")) return;
    setRebuilding(true);
    setStatus("");
    setDisconnectMessage("");
    setServiceLifecycleState("recovering");
    try {
      flushActiveTextEditorDraft();
      await saveCoordinator.flush("flush");
      await rebuildFrontend();
      manualClosedRef.current = false;
      await shutdownServer();
      await recoverEditorService(bridgePortRef.current, { expectShutdownFirst: true });
      rememberTransientStatus("构建并重启成功，页面已刷新");
      window.location.reload();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setStatus(`构建失败：${message}`);
      setRebuilding(false);
      setDisconnectMessage("");
      setServiceLifecycleState("running");
    }
  }

  async function handleRestartServer() {
    if (restarting || rebuilding || closing || commandSaving) return;
    if (globalDirty && !window.confirm("有未保存更改，重启服务会丢失这些更改。是否继续重启服务？")) return;
    setRestarting(true);
    setStatus("");
    setDisconnectMessage("");
    setServiceLifecycleState("recovering");
    try {
      flushActiveTextEditorDraft();
      await saveCoordinator.flush("flush");
      manualClosedRef.current = false;
      await shutdownServer();
      await recoverEditorService(bridgePortRef.current, { expectShutdownFirst: true });
      rememberTransientStatus("服务已重启，页面已刷新");
      window.location.reload();
    } catch (error) {
      setRestarting(false);
      setDisconnectMessage(error instanceof Error ? error.message : String(error));
      setServiceLifecycleState("disconnected");
    }
  }

  async function handleRecoverEditor() {
    if (closing || rebuilding || restarting || commandSaving) return;
    setDisconnectMessage("");
    setServiceLifecycleState("recovering");
    try {
      await reopenEditor(bridgePortRef.current);
      if (hasUnsavedChanges()) {
        setServiceLifecycleState("recoveredPendingReload");
        return;
      }
      window.location.reload();
    } catch (error) {
      setDisconnectMessage(error instanceof Error ? error.message : String(error));
      setServiceLifecycleState("disconnected");
    }
  }

  function handleReloadEditor() {
    window.location.reload();
  }

  if (serviceLifecycleState === "closed") {
    return (
      <main className="app-frame server-closed-page" style={appFrameStyle}>
        <section className="server-closed-state">
          <h1>服务已关闭</h1>
          <p>data-editor 后台服务已经停止。</p>
          <p>需要重新打开才能继续使用编辑器。</p>
        </section>
      </main>
    );
  }

  if (serviceLifecycleState === "recovering") {
    return (
      <main className="app-frame server-closed-page" style={appFrameStyle}>
        <section className="server-closed-state service-state--recovering">
          <h1>正在恢复编辑器</h1>
          <p>编辑器服务已断开，正在尝试自动恢复。</p>
        </section>
      </main>
    );
  }

  if (serviceLifecycleState === "recoveredPendingReload") {
    return (
      <main className="app-frame server-closed-page" style={appFrameStyle}>
        <section className="server-closed-state service-state--recovered-pending-reload">
          <h1>服务已恢复，等待重载</h1>
          <p>编辑器服务已经恢复，但当前仍有未保存改动。</p>
          <p>重新载入编辑器会丢失这些未保存改动。</p>
          <div className="server-state-actions">
            <button className="primary-button" onClick={handleReloadEditor} type="button">
              重新载入编辑器
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (serviceLifecycleState === "disconnected") {
    return (
      <main className="app-frame server-closed-page" style={appFrameStyle}>
        <section className="server-closed-state service-state--disconnected">
          <h1>服务已断开</h1>
          <p>自动恢复未成功。你可以手动尝试恢复编辑器。</p>
          {disconnectMessage ? <p className="status-text">{disconnectMessage}</p> : null}
          <div className="server-state-actions">
            <button className="primary-button" onClick={() => void handleRecoverEditor()} type="button">
              恢复编辑器
            </button>
          </div>
        </section>
      </main>
    );
  }

  if (serviceLifecycleState === "bridgeUnavailable") {
    return (
      <main className="app-frame server-closed-page" style={appFrameStyle}>
        <section className="server-closed-state service-state--bridge-unavailable">
          <h1>恢复入口不可用</h1>
          <p>当前无法通过页面自动恢复编辑器。</p>
          <p>请重新打开编辑器后，再刷新这个页面。</p>
          {disconnectMessage ? <p className="status-text">{disconnectMessage}</p> : null}
          <div className="server-state-actions">
            <button className="ghost-button" onClick={handleReloadEditor} type="button">
              重新打开编辑器
            </button>
          </div>
        </section>
      </main>
    );
  }

  const projectManagerDialog = <ProjectManagerDialog
    open={projectManagerOpen} projects={projects} activeProjectId={activeProjectId}
    busy={projectManagementBusy} error={projectManagementError} uncertain={projectRegistryUncertain}
    onOpenChange={open => { if (!projectManagementBusyRef.current) setProjectManagerOpen(open); }} onRefresh={() => { void refreshProjectRegistry(); }}
    onAdd={() => { setProjectManagerOpen(false); setAddProjectOpen(true); }}
    onReorder={reorderProjectList} onRemove={removeProjectFromList}
  />;

  if (!model) {
    return (
      <main className={`app-frame${isSidebarCollapsed ? " is-sidebar-collapsed" : ""}`} style={appFrameStyle}>
        {!isSidebarCollapsed ? <>
        <Sidebar
          projects={projects}
          activeProjectId={activeProjectId}
        files={orderedFiles}
        selectedPath={selectedPath}
        collections={[]}
        selectedCollection="$"
        metadata={[]}
        sidebarTreePreferences={activeSidebarPreferences.sidebarTree}
        sidebarTreeHasExplicitExpandedNodeIds={activeSidebarPreferences.hasExplicitExpandedNodeIds}
        onSelectFile={openFile}
        onReorderFiles={handleReorderFiles}
        onExpandedNodeIdsChange={handleSidebarExpandedNodeIdsChange}
        onSelectCollection={(path) => {
          setCollectionPath(path);
          setSelectedSourceRow(0, null);
          }}
          onSelectProject={selectProject}
          onOpenAddProject={() => setAddProjectOpen(true)}
          onOpenProjectSettings={() => setProjectSettingsOpen(true)}
          onOpenProjectManager={openProjectManager}
          onOpenAutomationSettings={() => setAutomationSettingsOpen(true)}
          onCollapse={() => setSidebarCollapsed(true, "expand")}
          collapseButtonRef={collapseSidebarButtonRef}
        />
        <div className="sidebar-resize-handle" onPointerDown={beginSidebarResize} aria-label="调整左侧栏宽度" role="separator" />
        </> : null}
        <section className="workspace empty-workspace">
          <header className="empty-workspace-header">
            {isSidebarCollapsed ? <button
              aria-controls="app-sidebar"
              aria-expanded="false"
              aria-label="展开侧边栏"
              className="ghost-button icon-button toolbar-expand-sidebar-button"
              onClick={() => setSidebarCollapsed(false, "collapse")}
              ref={expandSidebarButtonRef}
              title="展开侧边栏"
              type="button"
            ><icons.expandSidebar aria-hidden="true" size={16} /></button> : null}
          </header>
          <section className="empty-state">{status || "Loading..."}</section>
        </section>
        {projectManagerDialog}
        <ProjectSettingsDialog
          open={projectSettingsOpen}
          projects={projects}
          activeProjectId={activeProjectId}
          onOpenChange={setProjectSettingsOpen}
          onSaveProject={saveProjectSettings}
        />
        <AutomationSettingsDialog
          open={automationSettingsOpen}
          project={activeProject}
          files={files}
          profile={automationProfileState}
          bindings={automationBindingsState}
          favoriteIconIds={selectedViewProfile.favoriteSharedViewIconIds ?? []}
          favoritesEnabled={!!selectedViewProfileName}
          onToggleFavoriteIcon={handleToggleFavoriteSharedViewIcon}
          onOpenChange={setAutomationSettingsOpen}
          onSaved={(nextProfile, nextBindings) => {
            setAutomationProfileState(nextProfile);
            setAutomationBindingsState(nextBindings);
          }}
        />
        <AddProjectDialog
          open={addProjectOpen}
          onOpenChange={open => { if (!projectManagementBusyRef.current) setAddProjectOpen(open); }}
          onCreateProject={createProjectFromSettings}
          busy={projectManagementBusy || projectRegistryUncertain}
          error={projectManagementError}
          onRefresh={() => { void refreshProjectRegistry(); }}
        />
      </main>
    );
  }

  return (
    <main className={`app-frame${isSidebarCollapsed ? " is-sidebar-collapsed" : ""}`} style={appFrameStyle}>
      {!isSidebarCollapsed ? <>
      <Sidebar
        projects={projects}
        activeProjectId={activeProjectId}
        files={orderedFiles}
        selectedPath={selectedPath}
        collections={model.collections}
        selectedCollection={collectionPath}
        candidateCollections={candidateCollections}
        metadata={model.metadata ?? []}
        sidebarTreePreferences={activeSidebarPreferences.sidebarTree}
        sidebarTreeHasExplicitExpandedNodeIds={activeSidebarPreferences.hasExplicitExpandedNodeIds}
        onSelectFile={openFile}
        onReorderFiles={handleReorderFiles}
        onExpandedNodeIdsChange={handleSidebarExpandedNodeIdsChange}
        onSelectCollection={(path) => {
          setCollectionPath(path);
          setSelectedSourceRow(0, null);
          setDetailOpen(false);
        }}
        onSelectProject={selectProject}
        onOpenAddProject={() => setAddProjectOpen(true)}
        onOpenProjectSettings={() => setProjectSettingsOpen(true)}
          onOpenProjectManager={openProjectManager}
        onOpenAutomationSettings={() => setAutomationSettingsOpen(true)}
        onCollapse={() => setSidebarCollapsed(true, "expand")}
        collapseButtonRef={collapseSidebarButtonRef}
      />
      <div className="sidebar-resize-handle" onPointerDown={beginSidebarResize} aria-label="调整左侧栏宽度" role="separator" />
      </> : null}
      <section className="workspace">
        <Toolbar
          snapshot={toolbarSnapshot}
          dependencyLoadState={dependencyLoadState}
          onRetryDependencies={() => {
            if (dependencyLoadState.relations && dependencyLoadState.relations !== "loading") void loadRelationIndexes(viewConfig);
            if (dependencyLoadState.backlinks && dependencyLoadState.backlinks !== "loading") void loadBacklinkGridData();
          }}
          onQueryChange={handleToolbarQueryChange}
          onSaveSharedViewPublish={() => void handleSaveViewForEveryone()}
          onChangeSharedViewCollaborationMode={(mode) => { void handleChangeSharedViewCollaborationMode(mode); }}
          onRetrySharedViewDirectSave={handleRetrySharedViewDirectSave}
          onRefreshBuild={handleRefreshBuild}
          onRestartServer={handleRestartServer}
          onCloseServer={handleCloseServer}
          onResetView={handleResetView}
          onSelectViewProfile={handleSelectViewProfile}
          onCreateViewProfile={() => setNewProfileOpen(true)}
          onChangeTheme={handleChangeTheme}
          onChangeBaseFontSize={handleChangeBaseFontSize}
          onUnhideField={handleUnhideField}
          onUnhideAllFields={handleUnhideAllFields}
          onExpandSidebar={isSidebarCollapsed ? () => setSidebarCollapsed(false, "collapse") : undefined}
          expandSidebarButtonRef={expandSidebarButtonRef}
        />
        {detailReorderReactProfilingEnabled ? (
          <Profiler id="main-content" onRender={handleDetailReorderProfilerRender}>
            <div className="main-content">
              <Profiler id="view-tabs" onRender={handleDetailReorderProfilerRender}>
                <ViewTabs
                  snapshot={viewTabsSnapshot}
                  activeProjectId={activeProjectId}
                  selectedPath={selectedPath}
                  collectionPath={collectionPath}
                  onSelectView={handleSelectSharedView}
                  onAddRow={handleAddRow}
                  onManualSave={() => void persistChanges()}
                  onCreateTopLevelView={handleCreateTopLevelSharedView}
                  onCreateViewGroup={handleCreateSharedViewGroup}
                  onCreateViewInGroup={handleCreateSharedViewInGroup}
                  onRenameGroup={handleRenameSharedViewGroup}
                  onDuplicateGroup={handleDuplicateSharedViewGroup}
                  onDeleteGroup={handleDeleteSharedViewGroup}
                  onRenameView={handleRenameSharedView}
                  onDeleteView={handleDeleteSharedView}
                  onDuplicateView={handleDuplicateSharedView}
                  onUpdateViewIcon={handleUpdateSharedViewIcon}
                  favoriteIconIds={selectedViewProfile.favoriteSharedViewIconIds ?? []}
                  favoritesEnabled={!!selectedViewProfileName}
                  onToggleFavoriteIcon={handleToggleFavoriteSharedViewIcon}
                  onReorderViews={handleReorderSharedViews}
                  onToggleFilterBar={() => setFilterBarVisible((value) => !value)}
                  onToggleTableTextEditMode={() => setTableTextEditMode((value) => !value)}
                  onSetDocumentFieldEnabled={setDocumentFieldEnabled}
                  onSaveDocumentRoot={handleSaveDocumentRoot}
                  onRefreshDocumentIndex={handleRefreshDocumentIndex}
                  protectedIconPackIds={protectedSharedViewIconPackIds}
                />
              </Profiler>
              {filterBarVisible ? (
                <Profiler id="view-filter-bar" onRender={handleDetailReorderProfilerRender}>
                  <ViewFilterBar
                    snapshot={viewFilterBarSnapshot}
                    onChangeFilters={(filters) => updateActiveViewDraft({ filters })}
                    onChangeSorts={(sorts) => updateActiveViewDraft({ sorts })}
                    onAddFilter={handleAddFilter}
                    onCreateFormalOption={handleCreateFormalFilterOption}
                    onAutoOpenRuleHandled={handleAutoOpenFilterRuleHandled}
                    onResetView={handleResetSharedViewDraft}
                  />
                </Profiler>
              ) : null}
              {showPrimaryKeyCandidateBanner && selectedPath ? (
                <Profiler id="primary-key-banner" onRender={handleDetailReorderProfilerRender}>
                  <PrimaryKeyCandidateBanner
                    filePath={selectedPath}
                    collectionPath={collectionPath}
                    candidates={activePrimaryKeyCandidates}
                    fieldLabels={Object.fromEntries(Object.keys(fieldViewConfigs).map((fieldName) => [fieldName, fieldViewConfigs[fieldName]?.presentation?.label ?? fieldName]))}
                    onConfirm={openPrimaryKeyCandidateDialog}
                    onDismiss={dismissPrimaryKeyCandidates}
                  />
                </Profiler>
              ) : null}
              <Profiler id="data-table" onRender={handleDetailReorderProfilerRender}>
            {draftControls()}
            <DataTable
                  draftFlag={draftPolicy?.flag}
                  snapshot={tableSnapshot}
                  onScrollPositionChange={handleTableScrollPositionChange}
                  onSelectRow={selectRow}
                  onOpenDetail={openDetailForRow}
                  onOpenNestedDetail={openNestedDetailForRow}
                  onOpenBacklink={handleOpenBacklink}
                  onEditCell={handleTableEditCell}
                  onCommitMultiSelectDraft={handleTableCommitMultiSelectOptionFieldDraft}
                  onCommitSelectDraft={handleTableCommitSelectOptionFieldDraft}
                  onChangeFieldType={handleChangeFieldType}
                  onHideField={handleHideField}
                  onToggleWrapField={handleToggleWrapField}
                  onSetTitleField={handleSetTitleField}
                  onSetPrimaryKeyField={handleSetPrimaryKeyField}
                  onResizeField={handleResizeField}
                  onMoveField={handleMoveField}
                  onReorderFields={handleReorderFields}
                  onSort={handleSort}
                  onAddFilter={handleAddFilter}
                  onConfigureRelation={handleConfigureRelation}
                  onClearRelation={handleClearRelation}
                  onConfigureDocument={handleConfigureDocument}
                  onClearDocument={handleClearDocument}
                  onConfigurePresentation={handleConfigureFieldPresentation}
                  onOpenRelationTarget={handleOpenRelationTarget}
                  onAddRow={handleAddRow}
                  onDuplicateRow={handleDuplicateRow}
                  onReorderRows={handleReorderRows}
                  onDeleteRow={handleDeleteRow}
                  onAddField={handleAddField}
                  onDeleteField={handleDeleteField}
                />
              </Profiler>
              <Profiler id="detail-panel" onRender={handleDetailReorderProfilerRender}>
                <DetailPanel
                  projectId={activeProjectId}
                  inlineTemplates={inlineTemplates}
                  snapshot={detailSnapshot}
                  nestedSchemaResolver={nestedSchemaResolver}
                  initialNestedTarget={initialNestedTarget}
                  onConsumeInitialNestedTarget={(requestKey) => {
                    setPendingNestedOpen((current) => current?.requestKey === requestKey ? null : current);
                  }}
                  onCommitMultiSelectDraft={(fieldName, patch) => selectedRowId && handleCommitMultiSelectOptionFieldDraftByRowId(selectedRowId, fieldName, patch)}
                  onCommitSelectDraft={(fieldName, patch) => selectedRowId && handleCommitSelectOptionFieldDraftByRowId(selectedRowId, fieldName, patch)}
                  onOpenBacklink={handleOpenBacklink}
                  onRequestSyncSave={() => void persistChanges(true)}
                  onClearEntryActionStatus={dismissEntryActionStatus}
                  onOpenRelationTarget={handleOpenRelationTarget}
                  onSelectRow={selectRowById}
                  onClose={() => setDetailOpen(false)}
                  onPanelWidthChange={handleDetailPanelWidthChange}
                  onPanelWidthCommit={commitDetailPanelWidth}
                  onToggleDocumentPanel={toggleDocumentPanel}
                  onCloseDocumentPanel={() => persistDetailDocumentPanelOpen(false)}
                  onDocumentPanelWidthChange={handleDetailDocumentPanelWidthChange}
                  onDocumentPanelWidthCommit={commitDetailDocumentPanelWidth}
                  onEditField={(fieldName, value) => selectedRowId && handleEditCellByRowId(selectedRowId, fieldName, value)}
                  onReorderFields={handleReorderDetailFields}
                  onRunEntryAction={(actionId) => void handleRunDetailEntryAction(actionId)}
                  onRegisterActiveTextEditor={registerActiveTextEditor}
                />
              </Profiler>
            </div>
          </Profiler>
        ) : (
          <div className="main-content">
            <ViewTabs
              snapshot={viewTabsSnapshot}
              activeProjectId={activeProjectId}
              selectedPath={selectedPath}
              collectionPath={collectionPath}
              onSelectView={handleSelectSharedView}
              onAddRow={handleAddRow}
              onManualSave={() => void persistChanges()}
              onCreateTopLevelView={handleCreateTopLevelSharedView}
              onCreateViewGroup={handleCreateSharedViewGroup}
              onCreateViewInGroup={handleCreateSharedViewInGroup}
              onRenameGroup={handleRenameSharedViewGroup}
              onDuplicateGroup={handleDuplicateSharedViewGroup}
              onDeleteGroup={handleDeleteSharedViewGroup}
              onRenameView={handleRenameSharedView}
              onDeleteView={handleDeleteSharedView}
              onDuplicateView={handleDuplicateSharedView}
              onUpdateViewIcon={handleUpdateSharedViewIcon}
              favoriteIconIds={selectedViewProfile.favoriteSharedViewIconIds ?? []}
              favoritesEnabled={!!selectedViewProfileName}
              onToggleFavoriteIcon={handleToggleFavoriteSharedViewIcon}
              onReorderViews={handleReorderSharedViews}
              onToggleFilterBar={() => setFilterBarVisible((value) => !value)}
              onToggleTableTextEditMode={() => setTableTextEditMode((value) => !value)}
              onSetDocumentFieldEnabled={setDocumentFieldEnabled}
              onSaveDocumentRoot={handleSaveDocumentRoot}
              onRefreshDocumentIndex={handleRefreshDocumentIndex}
              protectedIconPackIds={protectedSharedViewIconPackIds}
            />
            {filterBarVisible ? (
              <ViewFilterBar
                snapshot={viewFilterBarSnapshot}
                onChangeFilters={(filters) => updateActiveViewDraft({ filters })}
                onChangeSorts={(sorts) => updateActiveViewDraft({ sorts })}
                onAddFilter={handleAddFilter}
                onCreateFormalOption={handleCreateFormalFilterOption}
                onAutoOpenRuleHandled={handleAutoOpenFilterRuleHandled}
                onResetView={handleResetSharedViewDraft}
              />
            ) : null}
            {showPrimaryKeyCandidateBanner && selectedPath ? (
              <PrimaryKeyCandidateBanner
                filePath={selectedPath}
                collectionPath={collectionPath}
                candidates={activePrimaryKeyCandidates}
                fieldLabels={Object.fromEntries(Object.keys(fieldViewConfigs).map((fieldName) => [fieldName, fieldViewConfigs[fieldName]?.presentation?.label ?? fieldName]))}
                onConfirm={openPrimaryKeyCandidateDialog}
                onDismiss={dismissPrimaryKeyCandidates}
              />
            ) : null}
            {draftControls()}
            <DataTable
              draftFlag={draftPolicy?.flag}
              snapshot={tableSnapshot}
              onScrollPositionChange={handleTableScrollPositionChange}
              onSelectRow={selectRow}
              onOpenDetail={openDetailForRow}
              onOpenNestedDetail={openNestedDetailForRow}
              onOpenBacklink={handleOpenBacklink}
              onEditCell={handleTableEditCell}
              onCommitMultiSelectDraft={handleTableCommitMultiSelectOptionFieldDraft}
              onCommitSelectDraft={handleTableCommitSelectOptionFieldDraft}
              onChangeFieldType={handleChangeFieldType}
              onHideField={handleHideField}
              onToggleWrapField={handleToggleWrapField}
              onSetTitleField={handleSetTitleField}
              onSetPrimaryKeyField={handleSetPrimaryKeyField}
              onResizeField={handleResizeField}
              onMoveField={handleMoveField}
              onReorderFields={handleReorderFields}
              onSort={handleSort}
              onAddFilter={handleAddFilter}
              onConfigureRelation={handleConfigureRelation}
              onClearRelation={handleClearRelation}
              onConfigureDocument={handleConfigureDocument}
              onClearDocument={handleClearDocument}
              onConfigurePresentation={handleConfigureFieldPresentation}
              onOpenRelationTarget={handleOpenRelationTarget}
              onAddRow={handleAddRow}
              onDuplicateRow={handleDuplicateRow}
              onReorderRows={handleReorderRows}
              onDeleteRow={handleDeleteRow}
              onAddField={handleAddField}
              onDeleteField={handleDeleteField}
            />
            <DetailPanel
                  projectId={activeProjectId}
              inlineTemplates={inlineTemplates}
              snapshot={detailSnapshot}
              nestedSchemaResolver={nestedSchemaResolver}
              initialNestedTarget={initialNestedTarget}
              onConsumeInitialNestedTarget={(requestKey) => {
                setPendingNestedOpen((current) => current?.requestKey === requestKey ? null : current);
              }}
              onCommitMultiSelectDraft={(fieldName, patch) => selectedRowId && handleCommitMultiSelectOptionFieldDraftByRowId(selectedRowId, fieldName, patch)}
              onCommitSelectDraft={(fieldName, patch) => selectedRowId && handleCommitSelectOptionFieldDraftByRowId(selectedRowId, fieldName, patch)}
              onOpenBacklink={handleOpenBacklink}
              onRequestSyncSave={() => void persistChanges(true)}
              onClearEntryActionStatus={dismissEntryActionStatus}
              onOpenRelationTarget={handleOpenRelationTarget}
              onSelectRow={selectRowById}
              onClose={() => setDetailOpen(false)}
              onPanelWidthChange={handleDetailPanelWidthChange}
              onPanelWidthCommit={commitDetailPanelWidth}
              onToggleDocumentPanel={toggleDocumentPanel}
              onCloseDocumentPanel={() => persistDetailDocumentPanelOpen(false)}
              onDocumentPanelWidthChange={handleDetailDocumentPanelWidthChange}
              onDocumentPanelWidthCommit={commitDetailDocumentPanelWidth}
              onEditField={(fieldName, value) => selectedRowId && handleEditCellByRowId(selectedRowId, fieldName, value)}
              onReorderFields={handleReorderDetailFields}
              onRunEntryAction={(actionId) => void handleRunDetailEntryAction(actionId)}
              onRegisterActiveTextEditor={registerActiveTextEditor}
            />
          </div>
        )}
      </section>
      <AddFieldDialog
        open={addFieldOpen}
        fieldName={newFieldName}
        fieldType={newFieldType}
        applyAll={newFieldApplyAll}
        onOpenChange={setAddFieldOpen}
        onFieldNameChange={setNewFieldName}
        onFieldTypeChange={setNewFieldType}
        onApplyAllChange={setNewFieldApplyAll}
        onConfirm={confirmAddField}
      />
      <CreateProfileDialog
        open={newProfileOpen}
        name={newProfileName}
        onOpenChange={setNewProfileOpen}
        onNameChange={setNewProfileName}
        onConfirm={handleCreateViewProfile}
      />
      <RelationConfigDialog
        open={relationConfigField != null}
        files={files}
        fieldName={relationConfigField}
        fieldLabel={relationConfigField ? (fieldViewConfigs[relationConfigField]?.presentation?.label ?? relationConfigField) : null}
        fieldViewConfigs={viewConfig.fields}
        config={relationConfigForDialog}
        onOpenChange={(open) => !open && setRelationConfigField(null)}
        onConfirm={confirmRelationConfig}
      />
      <DocumentFieldConfigDialog
        open={documentConfigField != null}
        fieldName={documentConfigField}
        fieldLabel={documentConfigField ? (fieldViewConfigs[documentConfigField]?.presentation?.label ?? documentConfigField) : null}
        sourcePath={selectedPath}
        docRoot={selectedPath ? (viewConfig.documentFiles[selectedPath]?.docRoot ?? null) : null}
        enabled={documentFieldConfigEnabled}
        onOpenChange={(open) => !open && setDocumentConfigField(null)}
        onConfirm={confirmDocumentFieldConfig}
      />
      <FieldPresentationDialog
        open={fieldPresentationField != null}
        fieldName={fieldPresentationField}
        presentation={fieldPresentationField ? fieldViewConfigs[fieldPresentationField]?.presentation : undefined}
        onOpenChange={(open) => !open && setFieldPresentationField(null)}
        onConfirm={confirmFieldPresentation}
      />
      <ConfirmDialog
        open={pendingDeleteRow != null}
        title="删除行"
        description={`删除当前 ${collectionPath} 记录？保存后会写入源文件。`}
        onOpenChange={(open) => !open && setPendingDeleteRow(null)}
        onConfirm={confirmDeleteRow}
      />
      <ConfirmDialog
        open={pendingDeleteField != null}
        title="删除字段"
        description={`删除字段 ${pendingDeleteField ?? ""}？将影响 ${pendingDeleteField ? rows.filter((row) => Object.hasOwn(row, pendingDeleteField)).length : 0} 条 records，保存后会写入源文件。`}
        onOpenChange={(open) => !open && setPendingDeleteField(null)}
        onConfirm={confirmDeleteField}
      />
      <PrimaryKeyCandidateDialog
        open={primaryKeyCandidateDialogOpen}
        filePath={selectedPath}
        collectionPath={collectionPath}
        candidates={activePrimaryKeyCandidates}
        fieldLabels={Object.fromEntries(Object.keys(fieldViewConfigs).map((fieldName) => [fieldName, fieldViewConfigs[fieldName]?.presentation?.label ?? fieldName]))}
        filtered={activePrimaryKeyCandidateAnalysis.filtered}
        warnings={activePrimaryKeyCandidateWarnings}
        value={selectedPrimaryKeyCandidate}
        onOpenChange={setPrimaryKeyCandidateDialogOpen}
        onValueChange={setSelectedPrimaryKeyCandidate}
        onConfirm={confirmPrimaryKeyCandidate}
      />
      <PrimaryKeySyncDialog
        open={primaryKeySyncDialogOpen}
        plan={primaryKeySyncPlan}
        result={primaryKeySyncResult}
        commandSaving={commandSaving}
        onOpenChange={setPrimaryKeySyncDialogOpen}
        onConfirm={confirmPrimaryKeySyncSave}
      />
      {projectManagerDialog}
      <ProjectSettingsDialog
        open={projectSettingsOpen}
        projects={projects}
        activeProjectId={activeProjectId}
        onOpenChange={setProjectSettingsOpen}
        onSaveProject={saveProjectSettings}
      />
      <AutomationSettingsDialog
        open={automationSettingsOpen}
        project={activeProject}
        files={files}
        profile={automationProfileState}
        bindings={automationBindingsState}
        favoriteIconIds={selectedViewProfile.favoriteSharedViewIconIds ?? []}
        favoritesEnabled={!!selectedViewProfileName}
        onToggleFavoriteIcon={handleToggleFavoriteSharedViewIcon}
        onOpenChange={setAutomationSettingsOpen}
        onSaved={(nextProfile, nextBindings) => {
          setAutomationProfileState(nextProfile);
          setAutomationBindingsState(nextBindings);
        }}
      />
      <AddProjectDialog
        open={addProjectOpen}
        onOpenChange={open => { if (!projectManagementBusyRef.current) setAddProjectOpen(open); }}
        onCreateProject={createProjectFromSettings}
          busy={projectManagementBusy || projectRegistryUncertain}
          error={projectManagementError}
          onRefresh={() => { void refreshProjectRegistry(); }}
      />
    </main>
  );
}

function AddFieldDialog(props: {
  open: boolean;
  fieldName: string;
  fieldType: FieldDisplayType;
  applyAll: boolean;
  onOpenChange: (open: boolean) => void;
  onFieldNameChange: (value: string) => void;
  onFieldTypeChange: (value: FieldDisplayType) => void;
  onApplyAllChange: (value: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title>新增字段</Dialog.Title>
          <label className="dialog-field">
            <span>字段名</span>
            <input value={props.fieldName} onChange={(event) => props.onFieldNameChange(event.target.value)} />
          </label>
          <label className="dialog-field">
            <span>显示类型</span>
            <Select.Root value={props.fieldType} onValueChange={(value) => props.onFieldTypeChange(value as FieldDisplayType)}>
              <Select.Trigger className="select-trigger">
                <Select.Value />
                <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                  <Select.Viewport>
                    {["Text", "Checkbox", "Select", "Document"].map((type) => (
                      <Select.Item className="menu-item" key={type} value={type}><Select.ItemText>{type}</Select.ItemText></Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </label>
          <label className="dialog-check">
            <input type="checkbox" checked={props.applyAll} onChange={(event) => props.onApplyAllChange(event.target.checked)} />
            Apply empty field to all rows
          </label>
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">取消</Dialog.Close>
            <button className="primary-button" onClick={props.onConfirm}>创建</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function CreateProfileDialog(props: {
  open: boolean;
  name: string;
  onOpenChange: (open: boolean) => void;
  onNameChange: (value: string) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title>新建视图配置</Dialog.Title>
          <label className="dialog-field">
            <span>配置名称</span>
            <input value={props.name} onChange={(event) => props.onNameChange(event.target.value)} />
          </label>
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">取消</Dialog.Close>
            <button className="primary-button" onClick={props.onConfirm}>创建</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function ProjectSettingsDialog(props: {
  open: boolean;
  projects: ProjectDefinition[];
  activeProjectId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaveProject: (project: ProjectDefinition) => void;
}) {
  const activeProject = props.projects.find((project) => project.id === props.activeProjectId) ?? null;
  const [name, setName] = useState("");
  const [root, setRoot] = useState("");
  const [sourcesText, setSourcesText] = useState("");

  useEffect(() => {
    if (!activeProject) {
      setName("");
      setRoot("");
      setSourcesText("");
      return;
    }
    setName(activeProject.name);
    setRoot(activeProject.root);
    setSourcesText(activeProject.dataSources.map((source) => `${source.id}|${source.label}|${source.kind}|${source.path}`).join("\n"));
  }, [activeProject]);

  function saveCurrentProject() {
    if (!activeProject) return;
    props.onSaveProject({
      ...activeProject,
      name,
      root,
      dataSources: parseDataSources(sourcesText),
    });
  }

  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content project-settings-dialog">
          <Dialog.Title>Project Settings</Dialog.Title>
          {activeProject ? (
            <div className="project-settings">
              <label className="dialog-field">
                <span>Name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label className="dialog-field">
                <span>Root</span>
                <input value={root} onChange={(event) => setRoot(event.target.value)} />
              </label>
              <label className="dialog-field">
                <span>Data Sources</span>
                <textarea
                  rows={Math.min(8, Math.max(3, activeProject.dataSources.length + 1))}
                  value={sourcesText}
                  onChange={(event) => setSourcesText(event.target.value)}
                />
              </label>
              <div className="sidebar-label">Data Sources</div>
              <div className="project-source-list">
                {parseDataSources(sourcesText).map((source) => (
                  <div className="project-source-row" key={source.id}>
                    <strong>{source.label}</strong>
                    <small>{source.kind}: {source.path}</small>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p>No active project.</p>
          )}
          <div className="dialog-actions">
            <Dialog.Close className="primary-button">Close</Dialog.Close>
            <button className="primary-button" disabled={!activeProject} onClick={saveCurrentProject} type="button">Save Project</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AutomationSettingsDialog(props: {
  open: boolean;
  project: ProjectDefinition | null;
  files: DataFile[];
  profile: UserAutomationProfile;
  bindings: DeviceEntryActionBindings;
  favoriteIconIds: SharedViewIconId[];
  favoritesEnabled: boolean;
  onToggleFavoriteIcon: (iconId: SharedViewIconId) => void;
  onOpenChange: (open: boolean) => void;
  onSaved: (profile: UserAutomationProfile, bindings: DeviceEntryActionBindings) => void;
}) {
  const [profile, setProfile] = useState<UserAutomationProfile>(props.profile);
  const [bindings, setBindings] = useState<DeviceEntryActionBindings>(props.bindings);
  const [targetCatalog, setTargetCatalog] = useState<AutomationTargetCatalogItem[]>([]);
  const [targetCatalogLoading, setTargetCatalogLoading] = useState(false);
  const [targetCatalogRetry,setTargetCatalogRetry]=useState(0);
  const [targetCatalogError, setTargetCatalogError] = useState<string | null>(null);
  const [skillCatalog, setSkillCatalog] = useState<AutomationSkillCatalog>({ provider: "codex", loadedAt: "", skills: [] });
  const [skillCatalogLoading, setSkillCatalogLoading] = useState(false);
  const [skillCatalogError, setSkillCatalogError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadedProjectId, setLoadedProjectId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [selectedRuleIndex, setSelectedRuleIndex] = useState<number | null>(null);
  const [iconPickerOpenRuleId, setIconPickerOpenRuleId] = useState<string | null>(null);
  const [skillPickerOpenRuleId, setSkillPickerOpenRuleId] = useState<string | null>(null);
  const [skillPickerQuery, setSkillPickerQuery] = useState("");
  const [targetPickerOpenId, setTargetPickerOpenId] = useState<string | null>(null);
  const [targetPickerQuery, setTargetPickerQuery] = useState("");
  const [projectInputPickerOpen, setProjectInputPickerOpen] = useState(false);
  const [projectInputPickerQuery, setProjectInputPickerQuery] = useState("");
  const [preflightMaintenanceOpen, setPreflightMaintenanceOpen] = useState(false);
  const [ruleSearchQuery, setRuleSearchQuery] = useState("");
  const [, setAutomationIconPackVersion] = useState(0);
  const profileRef = useRef(profile);
  const bindingsRef = useRef(bindings);
  const commitProfile = useCallback((updater: UserAutomationProfile | ((current: UserAutomationProfile) => UserAutomationProfile)) => {
    const current = profileRef.current;
    const resolved = typeof updater === "function"
      ? (updater as (current: UserAutomationProfile) => UserAutomationProfile)(current)
      : updater;
    // Keep unreadable historical rules in memory until their dedicated patch path repairs them.
    const next = "ruleIssues" in resolved
      ? resolved
      : { ...resolved, ruleIssues: current.ruleIssues };
    profileRef.current = next;
    setProfile(next);
  }, []);
  const commitBindings = useCallback((updater: DeviceEntryActionBindings | ((current: DeviceEntryActionBindings) => DeviceEntryActionBindings)) => {
    const current = bindingsRef.current;
    const next = typeof updater === "function"
      ? (updater as (current: DeviceEntryActionBindings) => DeviceEntryActionBindings)(current)
      : updater;
    bindingsRef.current = next;
    setBindings(next);
  }, []);
  const rules = profile.rules;
  const ruleIssues = profile.ruleIssues ?? [];
  const filteredRuleIndexes = useMemo(() => {
    const query = ruleSearchQuery.trim().toLowerCase();
    if (!query) return rules.map((_, index) => index);
    return rules.flatMap((rule, index) => {
      const binding = bindings.bindings[rule.id];
      const label = rule.label.trim().toLowerCase();
      const ruleId = rule.id.trim().toLowerCase();
      const skill = binding?.skill?.trim().toLowerCase() ?? "";
      return label.includes(query) || ruleId.includes(query) || skill.includes(query) ? [index] : [];
    });
  }, [bindings.bindings, ruleSearchQuery, rules]);
  const targetCatalogByFile = useMemo(
    () => Object.fromEntries(targetCatalog.map((item) => [item.file, item])) as Record<string, AutomationTargetCatalogItem>,
    [targetCatalog],
  );

  useEffect(() => {
    if (!props.open) return;
    commitProfile(props.profile);
    commitBindings(pruneOrphanAutomationRuleBindings(
      props.bindings,
      props.profile.rules.map((rule) => rule.id),
    ));
    setSelectedRuleIndex((current) => normalizeAutomationRuleSelection(current, props.profile.rules.length));
  }, [commitBindings, commitProfile, props.open, props.profile, props.bindings]);

  useEffect(() => {
    if (props.open) return;
    setSelectedRuleIndex(null);
    setIconPickerOpenRuleId(null);
    setSkillPickerOpenRuleId(null);
    setSkillPickerQuery("");
    setTargetPickerOpenId(null);
    setTargetPickerQuery("");
    setProjectInputPickerOpen(false);
    setProjectInputPickerQuery("");
    setPreflightMaintenanceOpen(false);
    setRuleSearchQuery("");
  }, [props.open]);

  useEffect(() => {
    setSelectedRuleIndex((current) => normalizeAutomationRuleSelection(current, rules.length));
  }, [rules.length]);

  useEffect(() => {
    setSelectedRuleIndex((current) => normalizeVisibleAutomationRuleSelection(
      current,
      filteredRuleIndexes,
      Boolean(ruleSearchQuery.trim()),
    ));
  }, [filteredRuleIndexes, ruleSearchQuery]);

  const refreshSkillCatalog = useCallback(async (projectId: string) => {
    setSkillCatalogLoading(true);
    setSkillCatalogError(null);
    try {
      const nextCatalog = await loadAutomationSkillCatalog(projectId);
      setSkillCatalog(nextCatalog);
    } catch (catalogError) {
      setSkillCatalogError(catalogError instanceof Error ? catalogError.message : String(catalogError));
    } finally {
      setSkillCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!props.open || !props.project?.id) return;
    let cancelled = false;
    setLoading(true);
    setLoadedProjectId((current) => (current === props.project!.id ? current : null));
    setError(null);
    setSaveMessage(null);
    Promise.all([
      loadAutomationProfile(props.project.id),
      loadAutomationBindings(props.project.id),
    ])
      .then(([nextProfile, nextBindings]) => {
        if (cancelled) return;
        commitProfile(nextProfile);
        commitBindings(pruneOrphanAutomationRuleBindings(
          nextBindings,
          nextProfile.rules.map((rule) => rule.id),
        ));
        setLoadedProjectId(props.project!.id);
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [props.open, props.project?.id]);

  useEffect(() => {
    if (!props.open || !props.project?.id) return;
    void refreshSkillCatalog(props.project.id);
  }, [props.open, props.project?.id, refreshSkillCatalog]);

  useEffect(()=>{setTargetCatalog(props.files.map(file=>({file:file.path,label:file.displayPath??file.path,collections:[]})));},[props.project?.id,props.files]);
  const targetFilesToLoadKey=JSON.stringify([...new Set((selectedRuleIndex==null?[]:rules[selectedRuleIndex]?.targets??[]).map(target=>target.file).filter(Boolean))]);
  useEffect(()=>{
    if(!props.open||!props.project?.id)return;
    const projectId=props.project.id,controller=new AbortController();let cancelled=false;
    const wanted=JSON.parse(targetFilesToLoadKey) as string[];
    setTargetCatalogLoading(wanted.length>0);setTargetCatalogError(null);
    void (async()=>{
      for(const file of wanted){
        if(cancelled)return;
        try{
          const metadata=await loadDocumentMetadata(file,projectId,{signal:controller.signal,priority:'background'});
          if(cancelled)return;
          const collections=metadata.collections.map(item=>item.path);
          setTargetCatalog(current=>current.map(item=>item.file===file?{...item,collections}:item));
          commitProfile(current=>({...current,rules:current.rules.map(rule=>({...rule,targets:rule.targets.map(target=>target.file===file&&!target.collection?{...target,collection:collections[0]??''}:target)}))}));
        }catch(error){if(!cancelled)setTargetCatalogError('目标集合读取失败：'+String((error as Error).message));}
      }
    })().finally(()=>{if(!cancelled)setTargetCatalogLoading(false);});
    return ()=>{cancelled=true;controller.abort();};
  },[props.open,props.project?.id,props.files,targetFilesToLoadKey,targetCatalogRetry,commitProfile]);

  const controlsDisabled = saving || loading || !props.project || loadedProjectId !== props.project.id || loadedProjectId === null;
  const skillCatalogMap = useMemo(
    () => new Map(skillCatalog.skills.map((item) => [item.id, item])),
    [skillCatalog.skills],
  );
  const bindingDefaults = bindings.defaults ?? {};
  const effectiveBindingDefaultModel = bindingDefaults.model?.trim() || defaultAutomationRuntime.model;
  const effectiveBindingDefaultReasoning = bindingDefaults.reasoning ?? defaultAutomationRuntime.reasoning;
  const effectiveBindingDefaultVerbosity = bindingDefaults.verbosity ?? defaultAutomationRuntime.verbosity;
  const effectiveBindingDefaultTimeoutMs = bindingDefaults.timeoutMs ?? defaultAutomationRuntime.timeoutMs;
  const bindingDefaultModelOptions = useMemo(
    () => buildAutomationModelOptions(bindingDefaults.model),
    [bindingDefaults.model],
  );
  const activeRules = rules.filter((rule) => rule.enabled);
  const commandCount = activeRules.filter((rule) => rule.execution.kind === "project-command").length;
  const bindingCounts = activeRules.filter((rule) => rule.execution.kind !== "project-command").reduce((summary, rule) => {
    const binding = bindings.bindings[rule.id];
    const bindingStatus = bindings.bindingStatuses?.[rule.id];
    if (!binding) {
      summary.missing += 1;
      return summary;
    }
    if (!binding.enabled || !binding.skill.trim() || bindingStatus?.status === "invalid") {
      summary.invalid += 1;
      return summary;
    }
    summary.ready += 1;
    return summary;
  }, { ready: 0, missing: 0, invalid: 0 });
  const validationIssues = useMemo(
    () => validateAutomationSettings(profile, bindings),
    [profile, bindings],
  );
  const validationIssuesByRuleId = useMemo(
    () => buildAutomationValidationIssuesByRuleId(profile, bindings),
    [profile, bindings],
  );
  const protectedIconPackIds = useMemo(
    () => collectProtectedIconPackIdsFromIcons(
      rules
        .map((rule) => rule.icon?.trim())
        .filter((iconId): iconId is SharedViewIconId => !!iconId),
    ),
    [rules],
  );

  useEffect(() => {
    if (!protectedIconPackIds.length) return;
    const missingPackIds = protectedIconPackIds.filter((packId) => !isSharedViewIconPackLoaded(packId as any));
    if (!missingPackIds.length) return;
    let cancelled = false;
    void (async () => {
      await Promise.all(missingPackIds.map((packId) => loadSharedViewIconPack(packId as any)));
      if (!cancelled) {
        setAutomationIconPackVersion((current) => current + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [protectedIconPackIds]);

  function renderRuleIcon(iconId: SharedViewIconId, size = 18) {
    const IconComponent = readSharedViewIconComponent(iconId) ?? sharedViewFallbackIcon;
    return <IconComponent size={size} />;
  }

  function updateRule(index: number, nextRule: EntryActionRule) {
    commitProfile((current) => {
      if (!current.rules[index]) return current;
      return {
        rules: current.rules.map((rule, currentIndex) => (currentIndex === index ? nextRule : rule)),
      };
    });
  }

  function updateRuleWith(index: number, updater: (rule: EntryActionRule) => EntryActionRule) {
    commitProfile((current) => {
      const rule = current.rules[index];
      if (!rule) return current;
      return {
        rules: current.rules.map((currentRule, currentIndex) => (
          currentIndex === index ? updater(rule) : currentRule
        )),
      };
    });
  }

  function updateRuleField<K extends keyof EntryActionRule>(index: number, field: K, value: EntryActionRule[K]) {
    updateRuleWith(index, (rule) => ({ ...rule, [field]: value }));
  }

  function updateRuleRuntimeField(index: number, field: "model" | "timeoutMs", value: string) {
    updateRuleWith(index, (rule) => {
      const nextRuntime = { ...(rule.runtime ?? {}) };
      if (field === "model") {
        const normalized = value.trim();
        if (normalized) nextRuntime.model = normalized;
        else delete nextRuntime.model;
      } else {
        const normalized = value.trim();
        if (!normalized) delete nextRuntime.timeoutMs;
        else {
          const parsed = Number(normalized);
          nextRuntime.timeoutMs = Number.isInteger(parsed) ? parsed : Number.NaN;
        }
      }
      return {
        ...rule,
        runtime: nextRuntime.model == null && nextRuntime.reasoning == null && nextRuntime.verbosity == null && nextRuntime.timeoutMs == null
          ? undefined
          : nextRuntime,
      };
    });
  }

  function updateRuleRuntimeSelectField(index: number, field: "reasoning" | "verbosity", value: string) {
    updateRuleWith(index, (rule) => {
      const nextRuntime = { ...(rule.runtime ?? {}) };
      if (!value.trim()) {
        delete nextRuntime[field];
      } else {
        nextRuntime[field] = value as never;
      }
      return {
        ...rule,
        runtime: nextRuntime.model == null && nextRuntime.reasoning == null && nextRuntime.verbosity == null && nextRuntime.timeoutMs == null
          ? undefined
          : nextRuntime,
      };
    });
  }

  function updateRuleTargets(index: number, nextTargets: EntryActionTarget[]) {
    updateRuleWith(index, (rule) => withProjectInputTargetFiles({ ...rule, targets: nextTargets }));
  }

  function addRuleTarget(index: number) {
    const file = targetCatalog[0]?.file ?? "";
    const collection = targetCatalogByFile[file]?.collections[0] ?? "";
    updateRuleWith(index, (rule) => withProjectInputTargetFiles({ ...rule, targets: [...rule.targets, { file, collection }] }));
  }

  function removeRuleTarget(index: number, targetIndex: number) {
    updateRuleWith(index, (rule) => withProjectInputTargetFiles({ ...rule, targets: rule.targets.filter((_, currentIndex) => currentIndex !== targetIndex) }));
  }

  function updateRuleTargetFile(index: number, targetIndex: number, file: string) {
    updateRuleWith(index, (rule) => ({
      ...rule,
      targets: rule.targets.map((target, currentIndex) => {
        if (currentIndex !== targetIndex) return target;
        const collectionOptions = resolveTargetCollectionOptions(targetCatalogByFile, file, target.collection);
        return {
          ...target,
          file,
          collection: targetCatalogByFile[file]?.collections[0] ?? "",
        };
      }),
    }));
  }

  function updateRuleTargetCollection(index: number, targetIndex: number, collection: string) {
    updateRuleWith(index, (rule) => ({
      ...rule,
      targets: rule.targets.map((target, currentIndex) => (
        currentIndex === targetIndex ? { ...target, collection } : target
      )),
    }));
  }

  function updateRuleTargetTextArtifact(index: number, targetIndex: number, enabled: boolean) {
    updateRuleWith(index, (rule) => withProjectInputTargetFiles({
      ...rule,
      targets: rule.targets.map((target, currentIndex) => {
        if (currentIndex !== targetIndex) return target;
        if (!enabled) {
          const { textArtifact: _textArtifact, ...nextTarget } = target;
          return nextTarget;
        }
        return {
          ...target,
          textArtifact: target.textArtifact ?? {},
        };
      }),
    }));
  }

  function buildTargetPickerId(targetIndex: number, kind: "file" | "collection") {
    return `${kind}:${targetIndex}`;
  }

  function updateRuleId(index: number, nextIdRaw: string) {
    const rule = profileRef.current.rules[index];
    if (!rule) return;
    const nextId = nextIdRaw.trim();
    const previousId = rule.id;
    updateRule(index, { ...rule, id: nextId });
    if (previousId === nextId) return;
    commitBindings(remapAutomationRuleBindingKey(bindingsRef.current, previousId, nextId));
  }

  function updateBinding(ruleId: string, nextBinding: EntryActionBinding) {
    commitBindings((current) => ({
      ...current,
      bindings: {
        ...current.bindings,
        [ruleId]: nextBinding,
      },
    }));
  }

  function updateProjectInput(index: number, paths: string[]) {
    const existing = profileRef.current.rules[index]?.execution.advancedExecution?.projectInput;
    if (!existing) return;
    updateRuleWith(index, (rule) => ({
      ...rule,
      execution: {
        ...rule.execution,
        advancedExecution: {
          projectInput: {
            paths: paths.map((item) => item.trim()).filter(Boolean),
          },
          ...(rule.execution.advancedExecution?.preflightId ? { preflightId: rule.execution.advancedExecution.preflightId } : {}),
        },
      },
    }));
  }

  function updatePreflightSelection(index: number, preflightId: string) {
    updateRuleWith(index, (rule) => {
      const advancedExecution = rule.execution.advancedExecution;
      const nextPreflightId = preflightId.trim();
      if (!advancedExecution && !nextPreflightId) return rule;
      return {
        ...rule,
        execution: {
          ...rule.execution,
          advancedExecution: {
            ...(advancedExecution?.projectInput ? { projectInput: advancedExecution.projectInput } : {}),
            ...(nextPreflightId ? { preflightId: nextPreflightId } : {}),
          },
        },
      };
    });
  }

  function setWorkspaceMode(index: number, workspaceMode: "snapshot" | "project-write") {
    updateRuleWith(index, (rule) => {
      const advancedExecution = rule.execution.advancedExecution;
      const { projectInput: _projectInput, ...projectWriteAdvanced } = advancedExecution ?? {};
      return {
        ...rule,
        execution: {
          ...rule.execution,
          workspaceMode,
          ...(workspaceMode === "project-write"
            ? (Object.keys(projectWriteAdvanced).length ? { advancedExecution: projectWriteAdvanced } : {})
            : (advancedExecution ? { advancedExecution } : {})),
        },
      };
    });
  }

  function setAdvancedExecutionEnabled(index: number, enabled: boolean) {
    updateRuleWith(index, (rule) => {
      const { advancedExecution, ...execution } = rule.execution;
      return {
        ...rule,
        execution: enabled
          // Advanced input always uses the project-skill host. The result policy stays
          // unchanged, so a proposal rule still returns the same proposal contract.
          ? { ...execution, kind: "project-skill", workspaceMode: "snapshot", advancedExecution: { projectInput: { paths: collectRuleTargetFiles(rule) }, ...(advancedExecution?.preflightId ? { preflightId: advancedExecution.preflightId } : {}) } }
          : { ...execution, ...(advancedExecution?.preflightId ? { advancedExecution: { preflightId: advancedExecution.preflightId } } : {}) },
      };
    });
  }

  function updatePreflight(preflightId: string, field: "label" | "description" | "recommendedSkills" | "interpreter" | "script" | "sha256" | "timeoutMs", value: string) {
    commitBindings((current) => {
      const previous = current.preflights?.[preflightId] ?? { label: preflightId, interpreter: "", script: "", sha256: "", timeoutMs: 30000 };
      const next = field === "timeoutMs"
        ? { ...previous, timeoutMs: Number(value) }
        : field === "recommendedSkills"
          ? { ...previous, recommendedSkills: value.split(",").map((item) => item.trim()).filter(Boolean) }
          : { ...previous, [field]: value.trim() };
      return { ...current, preflights: { ...(current.preflights ?? {}), [preflightId]: next } };
    });
  }

  function addPreflight() {
    commitBindings((current) => {
      const existing = current.preflights ?? {};
      let index = Object.keys(existing).length + 1;
      let id = `preflight-${index}`;
      while (existing[id]) id = `preflight-${++index}`;
      return {
        ...current,
        preflights: {
          ...existing,
          [id]: { label: `运行前检查 ${index}`, interpreter: "", script: "", sha256: "", timeoutMs: 30000 },
        },
      };
    });
  }

  function updateBindingDefaultsField(field: "model" | "timeoutMs", value: string) {
    commitBindings((current) => {
      const nextDefaults = { ...(current.defaults ?? {}) };
      if (field === "model") {
        const normalized = value.trim();
        if (normalized) nextDefaults.model = normalized;
        else delete nextDefaults.model;
      } else {
        const normalized = value.trim();
        if (!normalized) delete nextDefaults.timeoutMs;
        else {
          const parsed = Number(normalized);
          nextDefaults.timeoutMs = Number.isInteger(parsed) ? parsed : Number.NaN;
        }
      }
      return { ...current, defaults: nextDefaults };
    });
  }

  function updateBindingDefaultsSelectField(field: "reasoning" | "verbosity", value: string) {
    commitBindings((current) => {
      const nextDefaults = { ...(current.defaults ?? {}) };
      if (!value.trim()) delete nextDefaults[field];
      else nextDefaults[field] = value as never;
      return { ...current, defaults: nextDefaults };
    });
  }

  function removeRule(index: number) {
    const rule = rules[index];
    const nextSelectedRuleIndex = automationRuleSelectionAfterRemoval(selectedRuleIndex, index, rules.length);
    commitProfile((current) => ({
      rules: current.rules.filter((_, currentIndex) => currentIndex !== index),
    }));
    setSelectedRuleIndex(nextSelectedRuleIndex);
    if (!rule) return;
    commitBindings(removeAutomationRuleBinding(bindingsRef.current, rule.id));
  }

  function addRule() {
    const nextIdBase = "action";
    let nextId = `${nextIdBase}-${rules.length + 1}`;
    let counter = rules.length + 1;
    const existingIds = new Set(rules.map((rule) => rule.id));
    while (existingIds.has(nextId)) {
      counter += 1;
      nextId = `${nextIdBase}-${counter}`;
    }
    commitProfile((current) => ({
      rules: [
        ...current.rules,
        {
          id: nextId,
          label: "",
          icon: "wand",
          enabled: true,
          targets: [],
          payload: {
            includeRow: true,
            includeNeighbors: false,
          },
          execution: {
            kind: "project-skill",
            resultPolicy: "result-only",
          },
          contractId: `project.${nextId}.v1`,
        },
      ],
    }));
    commitBindings((current) => ({
      ...current,
      bindings: {
        ...current.bindings,
        [nextId]: {
          provider: "codex",
          skill: "",
          enabled: true,
        },
      },
    }));
    setSelectedRuleIndex(rules.length);
  }

  function isLegacyAdvancedRuleIssue(ruleIssue: NonNullable<UserAutomationProfile["ruleIssues"]>[number]) {
    const rawRule = ruleIssue.rawRule;
    if (!rawRule || typeof rawRule !== "object" || Array.isArray(rawRule)) return false;
    const execution = (rawRule as Record<string, unknown>).execution;
    if (!execution || typeof execution !== "object" || Array.isArray(execution)) return false;
    return "projectInput" in execution && !("advancedExecution" in execution);
  }

  async function repairLegacyAdvancedRule(ruleIssue: NonNullable<UserAutomationProfile["ruleIssues"]>[number]) {
    if (!props.project?.id || !profile.etag || !ruleIssue.ruleId) return;
    const rawRule = ruleIssue.rawRule;
    if (!rawRule || typeof rawRule !== "object" || Array.isArray(rawRule)) return;
    const execution = (rawRule as Record<string, unknown>).execution;
    if (!execution || typeof execution !== "object" || Array.isArray(execution)) return;
    const legacyProjectInput = (execution as Record<string, unknown>).projectInput;
    if (!legacyProjectInput || typeof legacyProjectInput !== "object" || Array.isArray(legacyProjectInput)) return;

    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const { projectInput: _legacyProjectInput, advancedExecution: _advancedExecution, ...baseExecution } = execution as Record<string, unknown>;
      const replacement = {
        ...(rawRule as Record<string, unknown>),
        execution: {
          ...baseExecution,
          advancedExecution: { projectInput: legacyProjectInput },
        },
      } as EntryActionRule;
      await patchAutomationProfileRule(ruleIssue.ruleId, replacement, ruleIssue.rawDigest, profile.etag, props.project.id);
      const [nextProfile, nextBindings] = await Promise.all([
        loadAutomationProfile(props.project.id),
        loadAutomationBindings(props.project.id),
      ]);
      commitProfile(nextProfile);
      commitBindings(pruneOrphanAutomationRuleBindings(nextBindings, nextProfile.rules.map((rule) => rule.id)));
      setSaveMessage(`已迁移规则“${ruleIssue.ruleId}”，请检查后保存。`);
    } catch (repairError) {
      setError(repairError instanceof Error ? repairError.message : String(repairError));
    } finally {
      setSaving(false);
    }
  }

  async function saveAutomationSettings() {
    if (!props.project?.id) return;
    if (profileRef.current.ruleIssues?.length) {
      setError("存在无法解析的历史规则。请先逐条迁移或修复，避免保存时覆盖它们。");
      setSaveMessage(null);
      return;
    }
    const latestProfile = profileRef.current;
    const latestBindings = pruneOrphanAutomationRuleBindings(
      bindingsRef.current,
      latestProfile.rules.map((rule) => rule.id),
    );
    commitBindings(latestBindings);
    const latestValidationIssues = validateAutomationSettings(latestProfile, latestBindings);
    if (latestValidationIssues.length > 0) {
      setError("请先修正自动化设置中的校验问题，再保存。");
      setSaveMessage(null);
      return;
    }
    setSaving(true);
    setError(null);
    setSaveMessage(null);
    try {
      const saved = await saveAutomationSettingsRequest(latestProfile, latestBindings, props.project.id);
      latestProfile.etag = saved.profile?.etag ?? latestProfile.etag;
      latestBindings.revision = saved.bindings?.revision ?? latestBindings.revision;
      const refreshedBindings = await loadAutomationBindings(props.project.id);
      commitBindings(refreshedBindings);
      props.onSaved(latestProfile, refreshedBindings);
      setSaveMessage("自动化设置已保存。");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : String(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content automation-settings-dialog">
          <Dialog.Title>自动化设置</Dialog.Title>
          <div className="automation-settings-frame">
            {props.project ? (
              <div className="automation-settings">
                <div className="automation-settings-overview">
                  <div className="automation-settings-summary">
                    <div className="automation-settings-summary__title">
                      <strong>{props.project.name}</strong>
                      <small>当前项目的个人自动化入口与本机绑定</small>
                    </div>
                    <div className="automation-settings-summary__stats" aria-label="自动化配置摘要">
                      <span className="automation-stat-chip">{rules.length} 条规则</span>
                      <span className="automation-stat-chip ok">{commandCount} 条项目程序</span>
                      <span className="automation-stat-chip ok">{bindingCounts.ready} 条 AI 绑定就绪</span>
                      <span className="automation-stat-chip">{bindingCounts.missing} 条缺失</span>
                      <span className="automation-stat-chip warn">{bindingCounts.invalid} 条无效</span>
                    </div>
                  </div>
                  <div className="automation-storage-note">
                    <strong>存储位置</strong>
                    <small>规则保存在个人自动化配置档；本机技能绑定与默认运行参数保存在项目本地 `.data-editor/local/automation-bindings.json`。</small>
                  </div>
                </div>
                <div className="automation-rule-section">
                  <div className="automation-rule-section__label">本机默认运行参数</div>
                  <div className="automation-rule-grid">
                    <label className="dialog-field">
                      <span>默认模型</span>
                      <Select.Root
                        value={bindingDefaults.model ?? automationRuntimeInheritValue}
                        onValueChange={(value) => updateBindingDefaultsField("model", value === automationRuntimeInheritValue ? "" : value)}
                      >
                        <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                          <Select.Value placeholder={buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.model)} />
                          <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                            <Select.Viewport>
                              <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.model)}</Select.ItemText></Select.Item>
                              {bindingDefaultModelOptions.map((option) => (
                                <Select.Item className="menu-item" key={option.value} value={option.value}><Select.ItemText>{option.label}</Select.ItemText></Select.Item>
                              ))}
                            </Select.Viewport>
                          </Select.Content>
                        </Select.Portal>
                      </Select.Root>
                    </label>
                    <label className="dialog-field">
                      <span>默认推理强度</span>
                      <Select.Root
                        value={bindingDefaults.reasoning ?? automationRuntimeInheritValue}
                        onValueChange={(value) => updateBindingDefaultsSelectField("reasoning", value === automationRuntimeInheritValue ? "" : value)}
                      >
                        <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                          <Select.Value placeholder={buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.reasoning)} />
                          <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                            <Select.Viewport>
                              <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.reasoning)}</Select.ItemText></Select.Item>
                              {["none", "low", "medium", "high", "xhigh"].map((value) => (
                                <Select.Item className="menu-item" key={value} value={value}><Select.ItemText>{value}</Select.ItemText></Select.Item>
                              ))}
                            </Select.Viewport>
                          </Select.Content>
                        </Select.Portal>
                      </Select.Root>
                    </label>
                    <label className="dialog-field">
                      <span>默认输出详略</span>
                      <Select.Root
                        value={bindingDefaults.verbosity ?? automationRuntimeInheritValue}
                        onValueChange={(value) => updateBindingDefaultsSelectField("verbosity", value === automationRuntimeInheritValue ? "" : value)}
                      >
                        <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                          <Select.Value placeholder={buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.verbosity)} />
                          <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                        </Select.Trigger>
                        <Select.Portal>
                          <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                            <Select.Viewport>
                              <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("系统默认", defaultAutomationRuntime.verbosity)}</Select.ItemText></Select.Item>
                              {["low", "medium", "high"].map((value) => (
                                <Select.Item className="menu-item" key={value} value={value}><Select.ItemText>{value}</Select.ItemText></Select.Item>
                              ))}
                            </Select.Viewport>
                          </Select.Content>
                        </Select.Portal>
                      </Select.Root>
                    </label>
                    <label className="dialog-field">
                      <span>默认超时（毫秒）</span>
                      <input
                        value={bindingDefaults.timeoutMs == null ? "" : String(bindingDefaults.timeoutMs)}
                        onChange={(event) => updateBindingDefaultsField("timeoutMs", event.target.value)}
                        placeholder={`留空使用系统默认 ${defaultAutomationRuntime.timeoutMs}`}
                        inputMode="numeric"
                        disabled={controlsDisabled}
                      />
                    </label>
                  </div>
                  <small>模型使用 `-m` 下发；推理强度与输出详略会通过 Codex CLI 的 config override 下发。</small>
                </div>
                <div className="automation-preflight-maintenance">
                  <div className="automation-preflight-maintenance__summary">
                    <div>
                      <strong>本机运行前检查</strong>
                      <small>{Object.keys(bindings.preflights ?? {}).length ? `已注册 ${Object.keys(bindings.preflights ?? {}).length} 个检查，供规则按需选择。` : "尚未注册检查；规则可直接选择“无运行前检查”。"}</small>
                    </div>
                    <button className="ghost-button automation-preflight-maintenance__trigger" onClick={() => setPreflightMaintenanceOpen((open) => !open)} type="button">
                      <icons.settings size={15} />
                      {preflightMaintenanceOpen ? "收起维护" : "维护"}
                    </button>
                  </div>
                  {preflightMaintenanceOpen ? (
                    <div className="automation-preflight-maintenance__content">
                      <small className="dialog-help">仅在需要新增或维护本机检查时填写。解释器、脚本和摘要不会写入项目规则。</small>
                      <div><button className="secondary-button" onClick={addPreflight} type="button">新增本机检查</button></div>
                      {Object.entries(bindings.preflights ?? {}).map(([preflightId, preflight]) => (
                        <div className="automation-validation-panel" key={preflightId}>
                          <strong>{preflightId}</strong>
                          <div className="automation-rule-grid">
                            <label className="dialog-field"><span>名称</span><input value={preflight.label} onChange={(event) => updatePreflight(preflightId, "label", event.target.value)} /></label>
                            <label className="dialog-field"><span>说明</span><input value={preflight.description ?? ""} onChange={(event) => updatePreflight(preflightId, "description", event.target.value)} /></label>
                            <label className="dialog-field"><span>推荐技能（逗号分隔）</span><input value={(preflight.recommendedSkills ?? []).join(", ")} onChange={(event) => updatePreflight(preflightId, "recommendedSkills", event.target.value)} /></label>
                            <label className="dialog-field"><span>超时（毫秒）</span><input type="number" value={preflight.timeoutMs} onChange={(event) => updatePreflight(preflightId, "timeoutMs", event.target.value)} /></label>
                            <label className="dialog-field"><span>解释器路径</span><input value={preflight.interpreter} onChange={(event) => updatePreflight(preflightId, "interpreter", event.target.value)} /></label>
                            <label className="dialog-field"><span>脚本路径</span><input value={preflight.script} onChange={(event) => updatePreflight(preflightId, "script", event.target.value)} /></label>
                            <label className="dialog-field automation-rule-grid__wide"><span>脚本 SHA-256</span><input value={preflight.sha256} onChange={(event) => updatePreflight(preflightId, "sha256", event.target.value)} /></label>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
                {skillCatalogError ? <div className="dialog-help">{skillCatalogError}</div> : null}
                {loading ? <div className="automation-settings-loading">正在加载自动化设置...</div> : null}
                <div className="automation-settings-header">
                  <div className="automation-settings-header__title">
                    <div className="sidebar-label">规则列表</div>
                    <small>{rules.length ? "按动作规则逐条配置入口、目标范围和本机绑定" : "先新增一条动作规则，再继续填写字段与绑定"}</small>
                  </div>
                  <button className="automation-add-rule-button" disabled={controlsDisabled} onClick={addRule} type="button">
                    <icons.addField size={16} />
                    <span>新增动作</span>
                  </button>
                </div>
                {ruleIssues.length ? (
                  <div className="automation-validation-panel">
                    <strong>需要迁移的历史规则</strong>
                    <ul className="automation-validation-list">
                      {ruleIssues.map((ruleIssue, index) => (
                        <li key={`${ruleIssue.ruleId ?? "unknown"}-${ruleIssue.rawDigest}`}>
                          <span>{ruleIssue.ruleId || `未命名规则 ${index + 1}`}：{ruleIssue.issues.join("；")}</span>
                          {isLegacyAdvancedRuleIssue(ruleIssue) ? (
                            <button
                              className="secondary-button"
                              disabled={controlsDisabled}
                              onClick={() => void repairLegacyAdvancedRule(ruleIssue)}
                              type="button"
                            >
                              迁移高级配置
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    <small>历史规则不会参与运行，也不会在全量保存时被覆盖。</small>
                  </div>
                ) : null}
                {rules.length ? (
                  <div className="automation-rules-shell">
                    <div className="automation-rule-nav-panel">
                      <label className="automation-rule-nav-search">
                        <icons.search size={14} />
                        <input
                          type="text"
                          value={ruleSearchQuery}
                          onChange={(event) => setRuleSearchQuery(event.target.value)}
                          placeholder="搜索规则名称、Rule Id 或技能"
                        />
                      </label>
                      <div className="automation-rule-nav">
                        {filteredRuleIndexes.length ? filteredRuleIndexes.map((ruleIndex) => {
                          const rule = rules[ruleIndex];
                          const binding = bindings.bindings[rule.id] ?? {
                            provider: "codex" as const,
                            skill: "",
                            enabled: true,
                          };
                          const bindingStatus = bindings.bindingStatuses?.[rule.id];
                          const issueCount = (
                            validationIssuesByRuleId[rule.id]
                            ?? validationIssuesByRuleId[`__index_${ruleIndex}`]
                            ?? []
                          ).length;
                          const skillUiState = resolveAutomationSkillUiState(binding, bindingStatus, skillCatalogMap);
                          const isSelected = ruleIndex === selectedRuleIndex;
                          return (
                            <button
                              key={`rule-nav-${ruleIndex}`}
                              type="button"
                              className={`automation-rule-nav-item ${isSelected ? "is-selected" : ""}`}
                              onClick={() => setSelectedRuleIndex(ruleIndex)}
                            >
                              <span className="automation-rule-nav-item__icon" data-view-icon={rule.icon || sharedViewDefaultIconId}>
                                {renderRuleIcon((rule.icon || sharedViewDefaultIconId) as SharedViewIconId, 16)}
                              </span>
                              <span className="automation-rule-nav-item__body">
                                <strong>{rule.label || rule.id || `动作 ${ruleIndex + 1}`}</strong>
                                <small>{rule.execution.kind === "project-command" ? "项目程序执行" : binding.skill.trim() || "未选择技能"}</small>
                              </span>
                              <span className="automation-rule-nav-item__meta">
                                <span className={`automation-rule-nav-item__status automation-rule-nav-item__status--${resolveAutomationSkillTone(rule.execution.kind === "project-command" ? "ready" : skillUiState.kind)}`}>
                                  {describeAutomationRuleStatus(rule, binding, issueCount)}
                                </span>
                                {issueCount > 0 ? <span className="automation-rule-nav-item__issue-count">{issueCount}</span> : null}
                              </span>
                            </button>
                          );
                        }) : (
                          <div className="automation-rule-nav-empty">
                            <strong>没有匹配的规则</strong>
                            <small>试试搜索按钮名称、Rule Id 或技能名。</small>
                          </div>
                        )}
                      </div>
                    </div>
                    {(() => {
                      const selectedIndex = selectedRuleIndex ?? -1;
                      const selectedRule = selectedIndex >= 0 ? rules[selectedIndex] : null;
                      if (!selectedRule) {
                        return (
                          <div className="automation-rule-empty-detail">
                            <strong>请选择一条规则</strong>
                            <small>左侧点击具体规则后，再在右侧编辑它的入口、目标和执行选项。</small>
                          </div>
                        );
                      }
                      const isProjectCommand = selectedRule.execution.kind === "project-command";
                      const binding = bindings.bindings[selectedRule.id] ?? {
                        provider: "codex" as const,
                        skill: "",
                        enabled: true,
                      };
                      const selectedRuleIssues = validationIssuesByRuleId[selectedRule.id]
                        ?? validationIssuesByRuleId[`__index_${selectedIndex}`]
                        ?? [];
                      const bindingStatus = bindings.bindingStatuses?.[selectedRule.id];
                      const skillUiState = resolveAutomationSkillUiState(binding, bindingStatus, skillCatalogMap);
                      const skillSelectValue = isAbsoluteSkillPath(binding.skill) ? "" : binding.skill;
                      const ruleModelOptions = buildAutomationModelOptions(selectedRule.runtime?.model);
                      return (
                        <section className="automation-rule-card">
                          <div className="automation-rule-card__header">
                            <div className="automation-rule-card__title-group">
                              <strong>{selectedRule.label || selectedRule.id || `动作 ${selectedIndex + 1}`}</strong>
                              <small>{selectedRule.enabled ? "规则已启用" : "规则未启用"} · {isProjectCommand ? "项目程序执行，无需本机技能绑定" : !bindings.bindings[selectedRule.id] ? "未配置本机技能绑定" : binding.enabled ? "AI 技能执行 · 本机绑定已启用" : "AI 技能执行 · 本机绑定未启用"}</small>
                            </div>
                            <button className="ghost-button danger-button" disabled={controlsDisabled} onClick={() => removeRule(selectedIndex)} type="button">删除</button>
                          </div>
                          {selectedRuleIssues.length ? (
                            <div className="automation-validation-panel">
                              <strong>当前规则的校验问题</strong>
                              <ul className="automation-validation-list">
                                {selectedRuleIssues.map((issue) => (
                                  <li key={issue}>{issue}</li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                          <div className="automation-rule-section">
                            <div className="automation-rule-section__label">基础信息</div>
                            <div className="automation-rule-grid">
                              <label className="dialog-field">
                                <span>Rule Id</span>
                                <input value={selectedRule.id} onChange={(event) => updateRuleId(selectedIndex, event.target.value)} />
                              </label>
                              <label className="dialog-field">
                                <span>按钮名称</span>
                                <input value={selectedRule.label} onChange={(event) => updateRuleField(selectedIndex, "label", event.target.value)} />
                              </label>
                              <label className="dialog-field">
                                <span>图标</span>
                                <SharedViewIconPicker
                                  open={iconPickerOpenRuleId === selectedRule.id}
                                  onOpenChange={(open) => setIconPickerOpenRuleId(open ? selectedRule.id : null)}
                                  value={(selectedRule.icon || sharedViewDefaultIconId) as SharedViewIconId}
                                  onSelectIcon={(iconId) => updateRuleField(selectedIndex, "icon", iconId)}
                                  favoriteIconIds={props.favoriteIconIds}
                                  favoritesEnabled={props.favoritesEnabled}
                                  onToggleFavoriteIcon={props.onToggleFavoriteIcon}
                                  protectedIconPackIds={protectedIconPackIds}
                                  trigger={(
                                    <button type="button" className="automation-icon-field-trigger" aria-label="打开图标选择器">
                                      <span className="automation-icon-field-trigger__preview" data-view-icon={selectedRule.icon || sharedViewDefaultIconId}>
                                        {renderRuleIcon((selectedRule.icon || sharedViewDefaultIconId) as SharedViewIconId)}
                                      </span>
                                      <span className="automation-icon-field-trigger__value">{selectedRule.icon || sharedViewDefaultIconId}</span>
                                      <icons.chevronDown size={16} />
                                    </button>
                                  )}
                                />
                              </label>
                              {!isProjectCommand ? (
                              <label className="dialog-field">
                                <span>技能</span>
                                <div className="automation-skill-field-row">
                                  <SearchablePicker
                                    open={skillPickerOpenRuleId === selectedRule.id}
                                    onOpenChange={(open) => {
                                      setSkillPickerOpenRuleId(open ? selectedRule.id : null);
                                    }}
                                    query={skillPickerQuery}
                                    onQueryChange={setSkillPickerQuery}
                                    searchAriaLabel="筛选技能"
                                    searchPlaceholder="筛选技能..."
                                    listAriaLabel="技能候选列表"
                                    contentClassName="automation-skill-picker-content"
                                    shellClassName="automation-skill-picker-shell"
                                    listClassName="automation-skill-picker-list"
                                    emptyContent={<div className="automation-skill-picker-empty">没有匹配的技能。</div>}
                                    trigger={(
                                      <button
                                        type="button"
                                        role="combobox"
                                        aria-expanded={skillPickerOpenRuleId === selectedRule.id}
                                        className={`select-trigger automation-skill-select-trigger automation-skill-select-trigger--${resolveAutomationSkillTone(skillUiState.kind)}`}
                                        aria-label="技能"
                                      >
                                        <span className="automation-skill-select-trigger__value">
                                          {skillSelectValue
                                            ? resolveAutomationSkillCatalogLabel(skillCatalogMap, skillSelectValue)
                                            : "从列表选择技能"}
                                        </span>
                                        <icons.chevronDown size={16} />
                                      </button>
                                    )}
                                  >
                                            <button
                                              className="searchable-picker-option automation-skill-picker-option"
                                              type="button"
                                              onClick={() => {
                                                updateBinding(selectedRule.id, { ...binding, skill: "" });
                                                setSkillPickerOpenRuleId(null);
                                                setSkillPickerQuery("");
                                              }}
                                            >
                                              <span className="automation-skill-picker-option__title">清空当前技能</span>
                                              <span className="automation-skill-picker-option__meta">移除这条规则的技能选择。</span>
                                            </button>
                                            {skillCatalog.skills
                                              .filter((item) => matchesAutomationSkillQuery(item, skillPickerQuery))
                                              .map((item) => (
                                                <button
                                                  className={`searchable-picker-option automation-skill-picker-option ${item.id === skillSelectValue ? "is-selected" : ""}`}
                                                  key={item.id}
                                                  type="button"
                                                  onClick={() => {
                                                    updateBinding(selectedRule.id, { ...binding, skill: item.id });
                                                    setSkillPickerOpenRuleId(null);
                                                    setSkillPickerQuery("");
                                                  }}
                                                >
                                                  <span className="automation-skill-picker-option__title">{item.label}</span>
                                                  <span className="automation-skill-picker-option__meta">{describeAutomationSkillCatalogSource(item)}</span>
                                                </button>
                                              ))}
                                  </SearchablePicker>
                                  <button
                                    aria-label="刷新技能列表"
                                    className="ghost-button automation-skill-refresh-icon"
                                    disabled={controlsDisabled || skillCatalogLoading || !props.project?.id}
                                    onClick={() => props.project?.id ? void refreshSkillCatalog(props.project.id) : undefined}
                                    title={skillCatalogLoading ? "刷新中..." : "刷新技能列表"}
                                    type="button"
                                  >
                                    <icons.refresh size={16} />
                                  </button>
                                </div>
                              </label>
                              ) : null}
                            </div>
                          </div>
                          {selectedRule.execution.kind === "project-command" ? (
                            <div className="automation-rule-section">
                              <div className="automation-rule-section__label">项目程序执行</div>
                              <small>直接运行项目声明的程序，无需 AI 技能、模型或本机技能绑定。程序配置由项目维护。</small>
                              <label className="dialog-field"><span>程序路径</span><input value={selectedRule.execution.command!.path} readOnly /></label>
                              <label className="dialog-field"><span>参数</span><input value={JSON.stringify(selectedRule.execution.command!.args)} readOnly /></label>
                              <small>超时：{selectedRule.execution.command!.timeoutMs} ms；结果经验证后以提案采用。</small>
                              <label className="dialog-check"><input type="checkbox" checked={selectedRule.enabled} onChange={(event) => updateRuleField(selectedIndex, "enabled", event.target.checked)} /><span>启用规则</span></label>
                            </div>
                          ) : (
                          <div className="automation-rule-section">
                              <div className="automation-rule-grid">
                                <label className="dialog-field">
                                  <span>工作范围</span>
                                  <select value={selectedRule.execution.workspaceMode ?? "snapshot"} onChange={(event) => setWorkspaceMode(selectedIndex, event.target.value as "snapshot" | "project-write")}>
                                    <option value="snapshot">只读快照（默认）</option>
                                    <option value="project-write">允许修改项目文件</option>
                                  </select>
                                </label>
                                <label className="dialog-field">
                                  <span>运行前检查</span>
                                  <select value={selectedRule.execution.advancedExecution?.preflightId ?? ""} onChange={(event) => updatePreflightSelection(selectedIndex, event.target.value)}>
                                    <option value="">无运行前检查</option>
                                    {Object.entries(bindings.preflights ?? {}).map(([preflightId, preflight]) => (
                                      <option key={preflightId} value={preflightId}>{preflight.label}{preflight.recommendedSkills?.includes(binding.skill) ? "（推荐）" : ""}</option>
                                    ))}
                                  </select>
                                </label>
                              </div>
                              {selectedRule.execution.workspaceMode !== "project-write" ? <label className="automation-option" title="启用后仅复制所选资料到临时快照。">
                                <input checked={Boolean(selectedRule.execution.advancedExecution?.projectInput)} onChange={(event) => setAdvancedExecutionEnabled(selectedIndex, event.target.checked)} type="checkbox" />
                                <span>需要读取项目资料</span>
                              </label> : <small className="dialog-help">此模式会在真实项目目录运行。项目资料选择器已关闭；所选本机检查会在真实项目目录执行。</small>}
                              {selectedRule.execution.workspaceMode !== "project-write" && selectedRule.execution.advancedExecution?.projectInput ? <>
                                <div className="automation-rule-section__label">项目资料</div>
                                <small className="dialog-help">当前规则的目标文件会自动保留。你可以补充其他文件或目录作为参考资料。</small>
                                <div className="automation-rule-grid">
                                  <label className="dialog-field">
                                    <span>项目资料</span>
                                    <SearchablePicker
                                      open={projectInputPickerOpen}
                                      onOpenChange={setProjectInputPickerOpen}
                                      query={projectInputPickerQuery}
                                      onQueryChange={setProjectInputPickerQuery}
                                      searchAriaLabel="筛选项目资料"
                                      searchPlaceholder="筛选文件或目录..."
                                      listAriaLabel="项目资料候选列表"
                                      contentClassName="automation-target-picker-content"
                                      listClassName="automation-target-picker-list"
                                      emptyContent={<div className="automation-skill-picker-empty">没有匹配的项目资料。</div>}
                                      trigger={(
                                        <button className="select-trigger automation-target-picker-trigger" type="button">
                                          <span className="automation-target-picker-trigger__value">已选 {selectedRule.execution.advancedExecution.projectInput.paths.length} 项资料</span>
                                          <icons.chevronDown size={16} />
                                        </button>
                                      )}
                                    >
                                      {buildProjectInputOptions(props.files, selectedRule.execution.advancedExecution.projectInput.paths)
                                        .filter((option) => matchesFileSearchQuery(option.path, projectInputPickerQuery))
                                        .map((option) => {
                                          const selected = selectedRule.execution.advancedExecution!.projectInput!.paths.includes(option.path);
                                          const locked = collectRuleTargetFiles(selectedRule).includes(option.path);
                                          return (
                                            <button
                                              className={`searchable-picker-option automation-target-picker-option ${selected ? "is-selected" : ""}`}
                                              key={option.path}
                                              type="button"
                                              onClick={() => {
                                                if (locked && selected) return;
                                                const current = selectedRule.execution.advancedExecution!.projectInput!.paths;
                                                updateProjectInput(selectedIndex, selected ? current.filter((path) => path !== option.path) : [...current, option.path]);
                                              }}
                                            >
                                              <span className="searchable-picker-option__title">{option.label}</span>
                                              <span className="searchable-picker-option__meta">{locked ? "当前目标，始终保留" : option.kind === "directory" ? "目录" : "文件"}</span>
                                            </button>
                                          );
                                        })}
                                    </SearchablePicker>
                                  </label>
                                </div>
                                {selectedRule.execution.advancedExecution.preflightId && bindings.preflights?.[selectedRule.execution.advancedExecution.preflightId]?.description ? (
                                  <small className="dialog-help">{bindings.preflights[selectedRule.execution.advancedExecution.preflightId].description}</small>
                                ) : null}
                              </> : null}
                            </div>
                          )}
                          <div className="automation-rule-section">
                            <div className="automation-rule-section__label">目标范围</div>
                            <div className="automation-target-editor">
                              <div className="automation-target-summary">
                                {selectedRule.targets.length ? selectedRule.targets.map((target, targetIndex) => (
                                  <span className="automation-target-chip" key={`${target.file}:${target.collection}:${targetIndex}`}>
                                    {describeAutomationTarget(target, targetCatalogByFile)}
                                  </span>
                                )) : (
                                  <small className="automation-target-empty">还没有目标。一个目标表示“某个文件里的某个 collection”。</small>
                                )}
                              </div>
                              {targetCatalogLoading ? <div className="automation-settings-loading">正在加载目标候选...</div> : null}
                              {targetCatalogError ? <div className="dialog-help">{targetCatalogError} <button type="button" onClick={()=>setTargetCatalogRetry(value=>value+1)}>重试目标集合</button></div> : null}
                              <div className="automation-target-list">
                                {selectedRule.targets.map((target, targetIndex) => {
                                  const collectionOptions = resolveTargetCollectionOptions(targetCatalogByFile, target.file, target.collection);
                                  const filePickerId = buildTargetPickerId(targetIndex, "file");
                                  const collectionPickerId = buildTargetPickerId(targetIndex, "collection");
                                  const visibleFileOptions = buildTargetFileOptions(targetCatalog, target.file)
                                    .filter((option) => matchesAutomationTargetFileQuery(option, targetPickerQuery));
                                  const visibleCollectionOptions = collectionOptions
                                    .filter((collection) => matchesAutomationTargetCollectionQuery(collection, targetPickerQuery));
                                  return (
                                    <div className="automation-target-row" key={`${target.file}:${target.collection}:${targetIndex}`}>
                                      <label className="dialog-field">
                                        <span>目标文件 {targetIndex + 1}</span>
                                        <SearchablePicker
                                          open={targetPickerOpenId === filePickerId}
                                          onOpenChange={(open) => {
                                            setTargetPickerOpenId(open ? filePickerId : null);
                                          }}
                                          query={targetPickerQuery}
                                          onQueryChange={setTargetPickerQuery}
                                          searchAriaLabel="筛选目标文件"
                                          searchPlaceholder="筛选文件..."
                                          listAriaLabel="目标文件候选列表"
                                          contentClassName="automation-target-picker-content"
                                          shellClassName="automation-skill-picker-shell"
                                          listClassName="automation-target-picker-list"
                                          emptyContent={<div className="searchable-picker-empty">没有匹配的文件。</div>}
                                          trigger={(
                                            <button
                                              type="button"
                                              role="combobox"
                                              aria-expanded={targetPickerOpenId === filePickerId}
                                              className="select-trigger automation-target-picker-trigger"
                                              aria-label={`目标文件 ${targetIndex + 1}`}
                                              title={target.file}
                                            >
                                              <span className="automation-target-picker-trigger__value">
                                                {describeTargetFileName(target.file)}
                                              </span>
                                              <icons.chevronDown size={16} />
                                            </button>
                                          )}
                                        >
                                          {visibleFileOptions.map((option) => (
                                            <button
                                              className={`searchable-picker-option automation-target-picker-option ${option.file === target.file ? "is-selected" : ""}`}
                                              key={option.file}
                                              type="button"
                                              onClick={() => {
                                                updateRuleTargetFile(selectedIndex, targetIndex, option.file);
                                                setTargetPickerOpenId(null);
                                                setTargetPickerQuery("");
                                              }}
                                              title={option.file}
                                            >
                                              <span className="searchable-picker-option__title">{describeTargetFileName(option.file)}</span>
                                            </button>
                                          ))}
                                        </SearchablePicker>
                                      </label>
                                      <label className="dialog-field">
                                        <span>目标集合 {targetIndex + 1}</span>
                                        <SearchablePicker
                                          open={targetPickerOpenId === collectionPickerId}
                                          onOpenChange={(open) => {
                                            setTargetPickerOpenId(open ? collectionPickerId : null);
                                          }}
                                          query={targetPickerQuery}
                                          onQueryChange={setTargetPickerQuery}
                                          searchAriaLabel="筛选目标集合"
                                          searchPlaceholder="筛选集合..."
                                          listAriaLabel="目标集合候选列表"
                                          contentClassName="automation-target-picker-content"
                                          shellClassName="automation-skill-picker-shell"
                                          listClassName="automation-target-picker-list"
                                          emptyContent={<div className="automation-skill-picker-empty">没有匹配的集合。</div>}
                                          trigger={(
                                            <button
                                              type="button"
                                              role="combobox"
                                              aria-expanded={targetPickerOpenId === collectionPickerId}
                                              className="select-trigger automation-target-picker-trigger"
                                              aria-label={`目标集合 ${targetIndex + 1}`}
                                              disabled={!targetCatalogByFile[target.file]?.collections.length}
                                            >
                                              <span className="automation-target-picker-trigger__value">
                                                {describeCollectionPath(target.collection)}
                                              </span>
                                              <icons.chevronDown size={16} />
                                            </button>
                                          )}
                                        >
                                                  {visibleCollectionOptions.length ? visibleCollectionOptions.map((collection) => (
                                                    <button
                                                      className={`searchable-picker-option automation-skill-picker-option automation-target-picker-option ${collection === target.collection ? "is-selected" : ""}`}
                                                      key={collection}
                                                      type="button"
                                                      onClick={() => {
                                                        updateRuleTargetCollection(selectedIndex, targetIndex, collection);
                                                        setTargetPickerOpenId(null);
                                                        setTargetPickerQuery("");
                                                      }}
                                                    >
                                                      <span className="automation-skill-picker-option__title">{describeCollectionPath(collection)}</span>
                                                    </button>
                                                  )) : null}
                                        </SearchablePicker>
                                      </label>
                                      <div className="automation-target-remove-slot">
                                        <span className="automation-target-remove-slot__spacer" aria-hidden="true">操作</span>
                                        <button
                                          aria-label={`删除目标 ${targetIndex + 1}`}
                                          className="ghost-button icon-button danger-button automation-target-remove"
                                          disabled={controlsDisabled}
                                          onClick={() => removeRuleTarget(selectedIndex, targetIndex)}
                                          title="删除目标"
                                          type="button"
                                        >
                                          <icons.close size={15} />
                                        </button>
                                      </div>
                                      <div className="automation-target-artifact">
                                        <label className="dialog-check">
                                          <input
                                            checked={Boolean(target.textArtifact)}
                                            disabled={controlsDisabled}
                                            onChange={(event) => updateRuleTargetTextArtifact(selectedIndex, targetIndex, event.target.checked)}
                                            type="checkbox"
                                          />
                                          <span>允许此目标读写 Markdown 文档</span>
                                        </label>
                                        {target.textArtifact ? (
                                          <div className="automation-target-artifact__fields">
                                            <p className="automation-target-artifact__hint">文档固定使用当前集合的主键 ID 命名，并写入该文件已配置的关联文档根目录。系统默认允许新建和更新，单篇文档上限为 256 KB。</p>
                                          </div>
                                        ) : null}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="automation-target-actions">
                                <button className="ghost-button" disabled={controlsDisabled || targetCatalogLoading || targetCatalog.length === 0} onClick={() => addRuleTarget(selectedIndex)} type="button">
                                  新增目标
                                </button>
                                <small>根数组或根对象会显示为“根集合 ($)”，因此即使多个文件都叫 `$`，也会和文件路径一起区分。</small>
                              </div>
                            </div>
                          </div>
                          {!isProjectCommand ? (
                          <div className="automation-rule-section">
                            <div className="automation-rule-section__label">执行选项</div>
                            <div className="automation-rule-grid">
                              <label className="dialog-field">
                                <span>模型</span>
                                <Select.Root
                                  value={selectedRule.runtime?.model ?? automationRuntimeInheritValue}
                                  onValueChange={(value) => updateRuleRuntimeField(selectedIndex, "model", value === automationRuntimeInheritValue ? "" : value)}
                                >
                                  <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                                    <Select.Value placeholder={buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultModel)} />
                                    <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                                  </Select.Trigger>
                                  <Select.Portal>
                                    <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                                      <Select.Viewport>
                                        <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultModel)}</Select.ItemText></Select.Item>
                                        {ruleModelOptions.map((option) => (
                                          <Select.Item className="menu-item" key={option.value} value={option.value}><Select.ItemText>{option.label}</Select.ItemText></Select.Item>
                                        ))}
                                      </Select.Viewport>
                                    </Select.Content>
                                  </Select.Portal>
                                </Select.Root>
                              </label>
                              <label className="dialog-field">
                                <span>推理强度</span>
                                <Select.Root
                                  value={selectedRule.runtime?.reasoning ?? automationRuntimeInheritValue}
                                  onValueChange={(value) => updateRuleRuntimeSelectField(selectedIndex, "reasoning", value === automationRuntimeInheritValue ? "" : value)}
                                >
                                  <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                                    <Select.Value placeholder={buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultReasoning)} />
                                    <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                                  </Select.Trigger>
                                  <Select.Portal>
                                    <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                                      <Select.Viewport>
                                        <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultReasoning)}</Select.ItemText></Select.Item>
                                        {["none", "low", "medium", "high", "xhigh"].map((value) => (
                                          <Select.Item className="menu-item" key={value} value={value}><Select.ItemText>{value}</Select.ItemText></Select.Item>
                                        ))}
                                      </Select.Viewport>
                                    </Select.Content>
                                  </Select.Portal>
                                </Select.Root>
                              </label>
                              <label className="dialog-field">
                                <span>输出详略</span>
                                <Select.Root
                                  value={selectedRule.runtime?.verbosity ?? automationRuntimeInheritValue}
                                  onValueChange={(value) => updateRuleRuntimeSelectField(selectedIndex, "verbosity", value === automationRuntimeInheritValue ? "" : value)}
                                >
                                  <Select.Trigger className="select-trigger" disabled={controlsDisabled}>
                                    <Select.Value placeholder={buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultVerbosity)} />
                                    <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                                  </Select.Trigger>
                                  <Select.Portal>
                                    <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                                      <Select.Viewport>
                                        <Select.Item className="menu-item" value={automationRuntimeInheritValue}><Select.ItemText>{buildAutomationInheritedOptionLabel("默认", effectiveBindingDefaultVerbosity)}</Select.ItemText></Select.Item>
                                        {["low", "medium", "high"].map((value) => (
                                          <Select.Item className="menu-item" key={value} value={value}><Select.ItemText>{value}</Select.ItemText></Select.Item>
                                        ))}
                                      </Select.Viewport>
                                    </Select.Content>
                                  </Select.Portal>
                                </Select.Root>
                              </label>
                              <label className="dialog-field">
                                <span>超时（毫秒）</span>
                                <input
                                  value={selectedRule.runtime?.timeoutMs == null ? "" : String(selectedRule.runtime.timeoutMs)}
                                  onChange={(event) => updateRuleRuntimeField(selectedIndex, "timeoutMs", event.target.value)}
                                  placeholder={`留空使用默认 ${effectiveBindingDefaultTimeoutMs}`}
                                  inputMode="numeric"
                                  disabled={controlsDisabled}
                                />
                              </label>
                            </div>
                            <small>推理强度通过 `model_reasoning_effort` 下发，输出详略通过 `model_verbosity` 下发。</small>
                            <div className="automation-rule-checks">
                              <label
                                className="dialog-check"
                                title="关闭后，这条规则不会在详情面板中作为可执行动作出现。"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedRule.enabled}
                                  onChange={(event) => updateRuleField(selectedIndex, "enabled", event.target.checked)}
                                />
                                <span>启用规则</span>
                              </label>
                              <label
                                className="dialog-check"
                                title="关闭后，这台电脑上不会实际执行这条规则，即使规则本身仍然保留。"
                              >
                                <input
                                  type="checkbox"
                                  checked={binding.enabled}
                                  onChange={(event) => updateBinding(selectedRule.id, { ...binding, enabled: event.target.checked })}
                                />
                                <span>在本机启用绑定</span>
                              </label>
                              <label
                                className="dialog-check"
                                title="执行技能时，把当前详情面板对应的这条记录一起放进请求上下文。"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedRule.payload.includeRow}
                                  onChange={(event) => updateRule(selectedIndex, {
                                    ...selectedRule,
                                    payload: {
                                      ...selectedRule.payload,
                                      includeRow: event.target.checked,
                                    },
                                  })}
                                />
                                <span>包含当前条目</span>
                              </label>
                              <label
                                className="dialog-check"
                                title="执行技能时，额外把当前条目前后的相邻记录也一起提供给技能参考。"
                              >
                                <input
                                  type="checkbox"
                                  checked={selectedRule.payload.includeNeighbors}
                                  onChange={(event) => updateRule(selectedIndex, {
                                    ...selectedRule,
                                    payload: {
                                      ...selectedRule.payload,
                                      includeNeighbors: event.target.checked,
                                    },
                                  })}
                                />
                                <span>包含相邻条目</span>
                              </label>
                            </div>
                          </div>
                          ) : null}
                        </section>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="project-source-row">
                    <strong>暂无个人自动化动作</strong>
                    <small>新增一条动作规则后，就可以为当前项目配置自己的 Codex 技能入口。</small>
                  </div>
                )}
                {error ? <div className="dialog-error">{error}</div> : null}
              </div>
            ) : (
              <p>当前没有活动项目。</p>
            )}
          </div>
          <div className="dialog-actions">
            {saveMessage ? <div className="automation-save-status" role="status">{saveMessage}</div> : null}
            <Dialog.Close className="ghost-button">关闭</Dialog.Close>
            <button
              className="primary-button"
              disabled={controlsDisabled || validationIssues.length > 0 || ruleIssues.length > 0}
              onClick={() => void saveAutomationSettings()}
              title={validationIssues.length > 0
                ? validationIssues.join("\n")
                : ruleIssues.length > 0
                  ? "请先迁移或修复历史规则。"
                  : undefined}
              type="button"
            >
              {saving ? "正在保存..." : "保存自动化设置"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function AddProjectDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateProject: (input: { name: string; root: string }) => void;
  busy: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectRoot, setNewProjectRoot] = useState("");

  useEffect(() => {
    if (props.open) return;
    setNewProjectName("");
    setNewProjectRoot("");
  }, [props.open]);

  function createNextProject() {
    props.onCreateProject({
      name: newProjectName.trim() || "Project",
      root: newProjectRoot.trim(),
    });
  }

  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title>添加项目</Dialog.Title>
          <Dialog.Description>添加已有项目目录，项目数据会保留在原目录。</Dialog.Description>
          {props.error ? <p role="alert">{props.error} <button type="button" className="ghost-button" onClick={props.onRefresh}>刷新列表</button></p> : null}
          <div className="project-settings-create">
            <label className="dialog-field">
              <span>New Project Name</span>
              <input value={newProjectName} onChange={(event) => setNewProjectName(event.target.value)} />
            </label>
            <label className="dialog-field">
              <span>New Project Root</span>
              <input value={newProjectRoot} onChange={(event) => setNewProjectRoot(event.target.value)} />
            </label>
          </div>
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">Close</Dialog.Close>
            <button className="primary-button" disabled={props.busy || !newProjectRoot.trim()} onClick={createNextProject} type="button">Add Project</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function parseDataSources(text: string) {
  const sources = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [id, label, kind, ...pathParts] = line.split("|");
      return {
        id: (id ?? "").trim(),
        label: (label ?? id ?? "").trim(),
        kind: kind?.trim() === "absolute" ? "absolute" as const : "relative" as const,
        path: pathParts.join("|").trim(),
      };
    })
    .filter((source) => source.id && source.path);
  return sources.length ? sources : [{ id: "data", label: "Data", kind: "relative" as const, path: "data" }];
}

function buildAutomationValidationIssuesByRuleId(profile: UserAutomationProfile, bindings: DeviceEntryActionBindings) {
  const issuesByRuleId: Record<string, string[]> = {};
  const seenRuleIds = new Set<string>();
  for (const [index, rule] of profile.rules.entries()) {
    const ruleIssues: string[] = [];
    const ruleId = rule.id.trim();
    if (!ruleId) {
      ruleIssues.push("Rule Id 不能为空。");
    } else {
      if (!/^[a-z0-9_-]+$/.test(ruleId)) {
        ruleIssues.push("Rule Id 只能包含小写字母、数字、`-`、`_`。");
      }
      if (seenRuleIds.has(ruleId)) {
        ruleIssues.push("Rule Id 不能重复。");
      }
      seenRuleIds.add(ruleId);
    }
    if (!rule.label.trim()) ruleIssues.push("按钮名称不能为空。");
    if (!rule.targets.length) ruleIssues.push("至少需要一个目标。");
    for (const target of rule.targets) {
      if (!target.file.trim()) ruleIssues.push("目标文件不能为空。");
      if (!target.collection.trim()) ruleIssues.push("目标集合不能为空。");
    }
    if (rule.runtime?.reasoning != null && !["none", "low", "medium", "high", "xhigh"].includes(rule.runtime.reasoning)) {
      ruleIssues.push("规则推理强度必须为 none / low / medium / high / xhigh。");
    }
    if (rule.runtime?.verbosity != null && !["low", "medium", "high"].includes(rule.runtime.verbosity)) {
      ruleIssues.push("规则输出详略必须为 low / medium / high。");
    }
    if (rule.runtime?.timeoutMs != null && (!Number.isInteger(rule.runtime.timeoutMs) || rule.runtime.timeoutMs <= 0)) {
      ruleIssues.push("规则超时时间必须为正整数。");
    }
    const binding = bindings.bindings[rule.id];
    if (rule.execution.kind !== "project-command") {
      if (binding) {
        if (binding.provider !== "codex") ruleIssues.push("当前仅支持 codex provider。");
        if (!binding.skill.trim()) ruleIssues.push("Skill 不能为空。");
      } else {
        ruleIssues.push("缺少本机绑定。");
      }
    }
    if (rule.execution.advancedExecution) {
      const projectInput = rule.execution.advancedExecution.projectInput;
      if (rule.execution.workspaceMode === "project-write" && projectInput) ruleIssues.push("允许修改项目文件时不能同时选择项目资料快照。");
      if (projectInput && !projectInput.paths.length) ruleIssues.push("最小项目输入至少需要一项。");
      const preflightId = rule.execution.advancedExecution.preflightId;
      if (preflightId) {
        const preflight = bindings.preflights?.[preflightId];
        if (!preflight || !preflight.interpreter || !preflight.script || !/^[a-f0-9]{64}$/i.test(preflight.sha256) || !Number.isInteger(preflight.timeoutMs) || preflight.timeoutMs <= 0 || preflight.timeoutMs > 120000) ruleIssues.push("所选运行前检查不可用。");
      }
    }
    const bindingStatus = bindings.bindingStatuses?.[rule.id];
    if (rule.execution.kind !== "project-command" && bindingStatus?.status === "invalid" && bindingStatus.message) {
      ruleIssues.push(bindingStatus.message);
    }
    issuesByRuleId[rule.id] = ruleIssues;
    if (!rule.id.trim()) issuesByRuleId[`__index_${index}`] = ruleIssues;
  }
  return issuesByRuleId;
}

function validateAutomationSettings(profile: UserAutomationProfile, bindings: DeviceEntryActionBindings) {
  const issues: string[] = [];
  const seenRuleIds = new Set<string>();
  for (const [index, rule] of profile.rules.entries()) {
    const prefix = `Rule ${index + 1}`;
    const ruleId = rule.id.trim();
    if (!ruleId) {
      issues.push(`${prefix}: Rule Id 不能为空。`);
    } else {
      if (!/^[a-z0-9_-]+$/.test(ruleId)) {
        issues.push(`${prefix}: Rule Id 只能使用小写字母、数字、_ 或 -。`);
      }
      if (seenRuleIds.has(ruleId)) {
        issues.push(`${prefix}: Rule Id "${ruleId}" 重复。`);
      }
      seenRuleIds.add(ruleId);
    }
    if (!rule.label.trim()) issues.push(`${prefix}: Label 不能为空。`);
    if (!rule.icon.trim()) issues.push(`${prefix}: Icon 不能为空。`);
    if (!rule.contractId.trim()) issues.push(`${prefix}: Contract Id 不能为空。`);
    if (rule.execution.kind === "proposal" && rule.execution.resultPolicy !== "proposal") issues.push(`${prefix}: proposal 只能使用 proposal result policy。`);
    if (rule.targets.length === 0) {
      issues.push(`${prefix}: 目标范围至少要有一项。`);
    } else {
      const seenTargets = new Set<string>();
      for (const target of rule.targets) {
        if (!target.file.trim()) issues.push(`${prefix}: 目标文件不能为空。`);
        if (!target.collection.trim()) issues.push(`${prefix}: 目标集合不能为空。`);
        const key = `${target.file}\u0000${target.collection}`;
        if (seenTargets.has(key)) issues.push(`${prefix}: 目标 "${target.file} / ${target.collection}" 重复。`);
        seenTargets.add(key);
      }
    }
    if (rule.runtime?.reasoning != null && !["none", "low", "medium", "high", "xhigh"].includes(rule.runtime.reasoning)) {
      issues.push(`${prefix}: 规则推理强度必须为 none / low / medium / high / xhigh。`);
    }
    if (rule.runtime?.verbosity != null && !["low", "medium", "high"].includes(rule.runtime.verbosity)) {
      issues.push(`${prefix}: 规则输出详略必须为 low / medium / high。`);
    }
    if (rule.runtime?.timeoutMs != null && (!Number.isInteger(rule.runtime.timeoutMs) || rule.runtime.timeoutMs <= 0)) {
      issues.push(`${prefix}: 规则超时时间必须为正整数。`);
    }
    if (rule.execution.advancedExecution) {
      if (rule.execution.kind !== "project-skill" || !["proposal", "result-only"].includes(rule.execution.resultPolicy)) issues.push(`${prefix}: 当前结果策略不支持高级执行配置。`);
      const projectInput = rule.execution.advancedExecution.projectInput;
      if (rule.execution.workspaceMode === "project-write" && projectInput) issues.push(`${prefix}: 允许修改项目文件时不能同时选择项目资料快照。`);
      if (projectInput && !projectInput.paths.length) issues.push(`${prefix}: 最小项目输入至少需要一项。`);
      const preflightId = rule.execution.advancedExecution.preflightId;
      if (preflightId) {
        const preflight = bindings.preflights?.[preflightId];
        if (!preflight || !preflight.interpreter || !preflight.script || !/^[a-f0-9]{64}$/i.test(preflight.sha256) || !Number.isInteger(preflight.timeoutMs) || preflight.timeoutMs <= 0 || preflight.timeoutMs > 120000) issues.push(`${prefix}: 所选运行前检查不可用。`);
      }
    }

    const binding = bindings.bindings[ruleId];
    if (!rule.enabled || rule.execution.kind === "project-command") continue;
    if (!binding) {
      issues.push(`${prefix}: 当前设备缺少 binding。`);
      continue;
    }
    if (binding.provider !== "codex") issues.push(`${prefix}: Provider 目前只支持 codex。`);
    if (!binding.skill.trim()) issues.push(`${prefix}: Skill 不能为空。`);
  }
  for (const ruleId of Object.keys(bindings.bindings)) {
    if (!seenRuleIds.has(ruleId)) {
      issues.push(`Binding "${ruleId}" 没有对应的 rule。`);
    }
  }
  if (bindings.defaults.timeoutMs != null && (!Number.isInteger(bindings.defaults.timeoutMs) || bindings.defaults.timeoutMs <= 0)) {
    issues.push("本机默认超时时间必须为正整数。");
  }
  if (bindings.defaults.reasoning != null && !["none", "low", "medium", "high", "xhigh"].includes(bindings.defaults.reasoning)) {
    issues.push("本机默认推理强度必须为 none / low / medium / high / xhigh。");
  }
  if (bindings.defaults.verbosity != null && !["low", "medium", "high"].includes(bindings.defaults.verbosity)) {
    issues.push("本机默认输出详略必须为 low / medium / high。");
  }
  return issues;
}

function describeAutomationRuleStatus(rule: EntryActionRule, binding: EntryActionBinding, issueCount: number) {
  if (issueCount > 0) return `${issueCount} 个问题`;
  if (!rule.enabled) return "未启用";
  if (rule.execution.kind === "project-command") return "正常";
  if (!binding.enabled) return "绑定关闭";
  return "正常";
}

function resolveVisibleEntryActions(input: {
  profile: UserAutomationProfile;
  bindings: DeviceEntryActionBindings;
  selectedPath: string | null;
  collectionPath: string;
}): EntryActionRule[] {
  if (!input.selectedPath) return [];
  return input.profile.rules
    .filter((rule) => rule.enabled !== false)
    .filter((rule) => rule.targets.some((target) => target.file === input.selectedPath && target.collection === input.collectionPath))
    .filter((rule) => {
      if (rule.execution.kind === "project-command") return true;
      const binding = input.bindings.bindings[rule.id];
      const bindingStatus = input.bindings.bindingStatuses?.[rule.id];
      return Boolean(binding && binding.enabled !== false && binding.skill.trim() && bindingStatus?.status !== "invalid");
    })
    .map((rule) => ({
      id: rule.id,
      label: rule.label,
      icon: rule.icon,
      enabled: true,
      targets: rule.targets.map((target) => ({ ...target })),
      payload: {
        includeRow: rule.payload.includeRow,
        includeNeighbors: rule.payload.includeNeighbors,
      },
      execution: rule.execution,
      contractId: rule.contractId,
      ...(rule.createAuthority ? { createAuthority: rule.createAuthority } : {}),
    }));
}

type AutomationTargetCatalogItem = {
  file: string;
  label: string;
  collections: string[];
};

function buildTargetFileOptions(catalog: AutomationTargetCatalogItem[], selectedFile: string) {
  const options = [...catalog];
  if (selectedFile && !options.some((item) => item.file === selectedFile)) {
    options.unshift({ file: selectedFile, label: selectedFile, collections: [] });
  }
  return options;
}

function collectRuleTargetFiles(rule: EntryActionRule) {
  return [...new Set(rule.targets.map((target) => target.file).filter(Boolean))];
}

function withProjectInputTargetFiles(rule: EntryActionRule): EntryActionRule {
  const projectInput = rule.execution.advancedExecution?.projectInput;
  if (!projectInput) return rule;
  return {
    ...rule,
    execution: {
      ...rule.execution,
      advancedExecution: {
        projectInput: {
          ...projectInput,
          paths: [...new Set([...projectInput.paths, ...collectRuleTargetFiles(rule)])],
        },
        ...(rule.execution.advancedExecution?.preflightId ? { preflightId: rule.execution.advancedExecution.preflightId } : {}),
      },
    },
  };
}

function buildProjectInputOptions(files: DataFile[], selectedPaths: string[]) {
  const options = new Map<string, { path: string; label: string; kind: "file" | "directory" }>();
  for (const file of files) {
    const filePath = file.path.replaceAll("\\", "/");
    options.set(filePath, { path: filePath, label: filePath, kind: "file" });
    const segments = filePath.split("/").filter(Boolean);
    for (let index = 1; index < segments.length; index += 1) {
      const directory = segments.slice(0, index).join("/");
      options.set(directory, { path: directory, label: `${directory}/`, kind: "directory" });
    }
  }
  for (const selectedPath of selectedPaths) {
    if (!options.has(selectedPath)) options.set(selectedPath, { path: selectedPath, label: selectedPath, kind: "file" });
  }
  return [...options.values()].sort((left, right) => left.path.localeCompare(right.path));
}

function describeTargetFileName(filePath: string) {
  return describeFileBasename(filePath);
}

function buildAutomationModelOptions(currentModel: string | null | undefined) {
  const options = [...automationModelOptions];
  const normalized = typeof currentModel === "string" ? currentModel.trim() : "";
  if (normalized && !options.some((option) => option.value === normalized)) {
    options.unshift({ value: normalized, label: normalized });
  }
  return options;
}

function buildAutomationInheritedOptionLabel(scopeLabel: string, value: string | number) {
  return `留空使用${scopeLabel}（${value}）`;
}

function matchesAutomationTargetFileQuery(option: AutomationTargetCatalogItem, query: string) {
  return matchesFileSearchQuery(option.file, query);
}

function resolveTargetCollectionOptions(
  catalogByFile: Record<string, AutomationTargetCatalogItem>,
  file: string,
  selectedCollection: string | null = null,
) {
  const collections = [...(catalogByFile[file]?.collections ?? [])];
  if (selectedCollection && !collections.includes(selectedCollection)) {
    collections.unshift(selectedCollection);
  }
  return collections;
}

function describeCollectionPath(collectionPath: string) {
  return collectionPath === "$" ? "根集合 ($)" : collectionPath;
}

function matchesAutomationTargetCollectionQuery(collectionPath: string, query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  const display = describeCollectionPath(collectionPath).toLowerCase();
  return collectionPath.toLowerCase().includes(normalized) || display.includes(normalized);
}

function describeAutomationTarget(target: EntryActionTarget, catalogByFile: Record<string, AutomationTargetCatalogItem>) {
  const fileLabel = describeTargetFileName(catalogByFile[target.file]?.label ?? target.file);
  return `${fileLabel} · ${describeCollectionPath(target.collection)}`;
}

function isAbsoluteSkillPath(value: string) {
  const skill = value.trim();
  return /^[a-zA-Z]:[\\/]/.test(skill) || skill.startsWith("\\\\") || skill.startsWith("/");
}

function resolveAutomationSkillCatalogLabel(skillCatalogMap: Map<string, AutomationSkillCatalogItem>, skill: string) {
  return skillCatalogMap.get(skill)?.label ?? skill;
}

function resolveAutomationSkillTone(kind: string) {
  if (kind === "ready") return "ready";
  if (kind === "invalid" || kind === "missing") return "invalid";
  return "muted";
}

function matchesAutomationSkillQuery(item: AutomationSkillCatalogItem, query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return true;
  return item.id.toLowerCase().includes(normalizedQuery)
    || item.label.toLowerCase().includes(normalizedQuery)
    || describeAutomationSkillCatalogSource(item).toLowerCase().includes(normalizedQuery);
}

function describeAutomationSkillCatalogSource(item: AutomationSkillCatalogItem) {
  switch (item.source) {
    case "project-agents":
      return "项目 .agents";
    case "user-codex-home":
      return "用户 .codex";
    case "user-agents-home":
      return "用户 .agents";
    default:
      return "其它来源";
  }
}

function resolveAutomationSkillUiState(
  binding: EntryActionBinding,
  bindingStatus: DeviceEntryActionBindingStatus | undefined,
  skillCatalogMap: Map<string, AutomationSkillCatalogItem>,
) {
  const skill = binding.skill.trim();
  if (!skill) {
    return { kind: "empty", label: "未选择", detail: "请先选择 skill。" };
  }
  if (binding.enabled === false) {
    return { kind: "invalid", label: "绑定已禁用", detail: "当前本机绑定未启用。" };
  }
  if (isAbsoluteSkillPath(skill)) {
    if (bindingStatus?.status === "ready") {
      return { kind: "ready", label: "绝对路径可用", detail: "当前值走本机绝对路径。" };
    }
    if (bindingStatus?.status === "invalid") {
      return { kind: "invalid", label: "绝对路径无效", detail: bindingStatus.message ?? "当前路径不可用。" };
    }
    return { kind: "manual", label: "绝对路径", detail: "当前值未走 catalog 列表。" };
  }
  if (bindingStatus?.status === "ready") {
    return skillCatalogMap.has(skill)
      ? { kind: "ready", label: "已就绪", detail: "当前 skill 已命中列表且运行时可用。" }
      : { kind: "ready", label: "运行时可用", detail: "当前 skill 可用，但最新列表未命中。" };
  }
  if (bindingStatus?.status === "invalid") {
    return { kind: "invalid", label: "当前无效", detail: bindingStatus.message ?? "当前运行时校验失败。" };
  }
  if (bindingStatus?.status === "missing") {
    return { kind: "missing", label: "未绑定", detail: bindingStatus.message ?? "当前设备缺少绑定。" };
  }
  if (skillCatalogMap.has(skill)) {
    return { kind: "catalog", label: "已命中列表", detail: "保存时会继续做真实校验。" };
  }
  return { kind: "missing", label: "列表未命中", detail: "可刷新列表，或直接输入绝对路径。" };
}

function ConfirmDialog(props: {
  open: boolean;
  title: string;
  description: string;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content">
          <Dialog.Title>{props.title}</Dialog.Title>
          <Dialog.Description>{props.description}</Dialog.Description>
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">取消</Dialog.Close>
            <button className="primary-button danger-button" onClick={props.onConfirm}>确认删除</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PrimaryKeyCandidateDialog(props: {
  open: boolean;
  filePath: string | null;
  collectionPath: string;
  candidates: PrimaryKeyCandidate[];
  fieldLabels: Record<string, string>;
  filtered: FilteredPrimaryKeyCandidate[];
  warnings: string[];
  value: string;
  onOpenChange: (open: boolean) => void;
  onValueChange: (value: string) => void;
  onConfirm: () => void;
}) {
  const hasMultiple = props.candidates.length > 1;
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content primary-key-candidate-dialog">
          <Dialog.Title>{hasMultiple ? "选择主键" : "确认主键"}</Dialog.Title>
          <Dialog.Description className="dialog-description">
            {hasMultiple
              ? `为 ${props.filePath ?? ""} / ${props.collectionPath} 选择一个 primary key。`
              : `将 ${props.fieldLabels[props.value] ?? props.value} 设为 ${props.filePath ?? ""} / ${props.collectionPath} 的 primary key。`}
          </Dialog.Description>
          {hasMultiple ? (
            <label className="dialog-field">
              <span>候选字段</span>
              <Select.Root value={props.value} onValueChange={props.onValueChange}>
                <Select.Trigger className="select-trigger">
                  <Select.Value />
                  <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                  <Select.Content className="menu-content select-content" position="popper" sideOffset={6}>
                    <Select.Viewport>
                      {props.candidates.map((candidate) => (
                        <Select.Item className="menu-item" key={candidate.fieldName} value={candidate.fieldName}>
                          <Select.ItemText>{props.fieldLabels[candidate.fieldName] ?? candidate.fieldName}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.Viewport>
                  </Select.Content>
                </Select.Portal>
              </Select.Root>
            </label>
          ) : null}
          {props.candidates.length ? (
            <div className="primary-key-candidate-summary">
              {props.candidates.map((candidate) => (
                <div className={`primary-key-candidate-summary__row ${candidate.fieldName === props.value ? "is-selected" : ""}`} key={candidate.fieldName}>
                  <strong>{props.fieldLabels[candidate.fieldName] ?? candidate.fieldName}</strong>
                  <small>
                    {candidate.confidence === "high" ? "高置信" : "次级候选"} · 唯一值 {candidate.uniqueCount} · 缺失 {candidate.missingCount}
                  </small>
                </div>
              ))}
            </div>
          ) : null}
          {props.filtered.length ? (
            <details className="primary-key-candidate-filtered">
              <summary>已过滤字段</summary>
              <div className="primary-key-candidate-filtered__list">
                {props.filtered.map((candidate) => (
                  <div className="primary-key-candidate-filtered__row" key={candidate.fieldName}>
                    <strong>{props.fieldLabels[candidate.fieldName] ?? candidate.fieldName}</strong>
                    <small>{formatFilteredCandidateReason(candidate)}</small>
                  </div>
                ))}
              </div>
            </details>
          ) : null}
          {props.warnings.length ? (
            <div className="primary-key-candidate-warning-list">
              {props.warnings.map((warning) => (
                <p className="warning" key={warning}>{warning}</p>
              ))}
            </div>
          ) : (
            <p className="dialog-description">启用主键保护、关联目标校验、改名影响分析。</p>
          )}
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">取消</Dialog.Close>
            <button className="primary-button" disabled={!props.value} onClick={props.onConfirm}>确认</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PrimaryKeySyncDialog(props: {
  open: boolean;
  plan: PrimaryKeySyncPlan | null;
  result: SaveDocumentsResult | null;
  commandSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) {
  const plan = props.plan;
  const sourceFiles = plan?.sourceFiles ?? [];
  const canConfirm = Boolean(plan && !plan.blockingIssues.length && plan.rewrites.length > 0);
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content className="dialog-content primary-key-sync-dialog">
          <Dialog.Title>保存并同步引用</Dialog.Title>
          <Dialog.Description className="dialog-description">
            {plan
              ? `${plan.targetRowLabel} / ${plan.oldValue} ? ${plan.newValue}`
              : "当前没有可同步的主键改名。"}
          </Dialog.Description>
          {plan ? (
            <>
              <div className="primary-key-sync-summary">
                <div className="primary-key-sync-summary__row">
                  <strong>将更新 {plan.rewrites.length} 条显式关联</strong>
                  <small>涉及 {sourceFiles.length} 个来源文件</small>
                </div>
                {sourceFiles.length ? (
                  <div className="primary-key-sync-files">
                    {sourceFiles.map((filePath) => (
                      <span className="relation-token neutral" key={filePath}>{filePath}</span>
                    ))}
                  </div>
                ) : null}
              </div>
              {plan.blockingIssues.length ? (
                <div className="primary-key-sync-warning-list">
                  <p className="warning">{describePrimaryKeySyncBlockingIssues(plan)}</p>
                </div>
              ) : null}
              {plan.skipped.length ? (
                <details className="primary-key-sync-skipped">
                  <summary>本次未处理的命中 {plan.skipped.length}</summary>
                  <div className="primary-key-sync-skipped__list">
                    {plan.skipped.map((item) => (
                      <div className="primary-key-sync-skipped__row" key={`${item.relationKey}:${item.rowIndex}`}>
                        <strong>{item.rowLabel}</strong>
                        <small>{formatSkippedRewriteReason(item.reason)}</small>
                      </div>
                    ))}
                  </div>
                </details>
              ) : null}
              <div className="primary-key-sync-preview">
                {plan.rewrites.slice(0, 12).map((item) => (
                  <div className="primary-key-sync-preview__row" key={`${item.relationKey}:${item.rowIndex}`}>
                    <strong>{item.rowLabel}</strong>
                    <small>{item.sourceFile} / {item.sourceCollection} / {item.fieldPath.join(".")}</small>
                  </div>
                ))}
                {plan.rewrites.length > 12 ? (
                  <p className="dialog-description">其余 {plan.rewrites.length - 12} 条将在保存时一并同步。</p>
                ) : null}
              </div>
              {props.result && !props.result.ok ? (
                <p className="warning">{describePrimaryKeySyncSaveResult(props.result)}</p>
              ) : null}
            </>
          ) : null}
          <div className="dialog-actions">
            <Dialog.Close className="ghost-button">取消</Dialog.Close>
            <button className="primary-button" disabled={!canConfirm || props.commandSaving} onClick={props.onConfirm}>
              {props.commandSaving ? "保存中..." : "确认同步"}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function formatSkippedRewriteReason(reason: "unsupported-multi" | "unsupported-nested-path") {
  if (reason === "unsupported-multi") return "多值 relation 暂未纳入首版同步范围。";
  return "嵌套路径 relation 暂未纳入首版同步范围。";
}

function formatFilteredCandidateReason(candidate: FilteredPrimaryKeyCandidate) {
  const reasons: string[] = [];
  if (candidate.reasons.includes("duplicate-values")) {
    reasons.push(`有重复值（${candidate.presentCount + candidate.missingCount} 条中唯一值 ${candidate.uniqueCount}）`);
  }
  if (candidate.reasons.includes("too-many-missing")) {
    reasons.push(`缺失过多（${candidate.presentCount + candidate.missingCount} 条中缺失 ${candidate.missingCount}）`);
  }
  return reasons.join("，");
}

function buildFieldConfig(
  path: string | null,
  collectionPath: string,
  viewId: string | null,
  model: DocumentModel | null,
  viewConfig: ViewConfig,
  mode: "local" | "profile",
  profile: UserViewProfile | null,
  extraFields: string[] = [],
  classified?: {main: string[]; nested: string[]},
): FieldConfig {
  const displayTypes: Record<string, FieldDisplayType> = {};
  const activeState = path && viewId
    ? readViewLayoutState({
      mode,
      path,
      collectionPath,
      viewId,
      localState: readLocalViewState({
        path,
        collectionPath,
        viewId,
        localStorage: window.localStorage,
      }),
      profile,
    })
    : emptyLocalViewState();
  const hidden = new Set<string>(activeState.hidden);
  const wrapped = new Set<string>(activeState.wrapped);
  const widths: Record<string, number> = { ...activeState.widths };
  const order = [...activeState.order];
  const detailOrder = [...activeState.detailOrder];
  if (!path || !model) return { displayTypes, hidden, wrapped, widths, order, detailOrder };
  const rowsInCollection = getRows(model, collectionPath) as DataRecord[];
  const classification = classified ?? getCollectionFields(model, collectionPath);
  const fields = [...new Set([...classification.main, ...classification.nested, ...extraFields])];
  for (const field of fields) {
    const sample = rowsInCollection.find((row) => row[field] !== undefined && row[field] !== null)?.[field]
      ?? rowsInCollection.find((row) => row[field] !== undefined)?.[field];
    const displayType = viewConfig.fields[fieldViewConfigKey(path, collectionPath, field) ?? ""]?.type;
    if (displayType) displayTypes[field] = resolveCompatibleDisplayType(displayType, sample);
    if (!Number.isFinite(widths[field]) || widths[field] <= 0) delete widths[field];
  }
  return { displayTypes, hidden, wrapped, widths, order, detailOrder };
}

function getOrderedFields(model: DocumentModel, collectionPath: string, order: string[], extraFields: string[] = [], classified = getCollectionFields(model, collectionPath)) {
  return orderColumns([
    ...classified.main,
    ...classified.nested,
    ...extraFields,
  ], order);
}

function orderColumns(columns: string[], order: string[]) {
  const seen = new Set<string>();
  const known = order.filter((field) => {
    if (!columns.includes(field) || seen.has(field)) return false;
    seen.add(field);
    return true;
  });
  const rest = columns.filter((field) => !known.includes(field));
  return [...known, ...rest];
}

function sameRecord<T extends string | number>(previous: Record<string, T>, next: Record<string, T>) {
  const previousKeys = Object.keys(previous);
  const nextKeys = Object.keys(next);
  return previousKeys.length === nextKeys.length && previousKeys.every((key) => previous[key] === next[key]);
}

function sameSet(previous: Set<string>, next: Set<string>) {
  return previous.size === next.size && [...previous].every((value) => next.has(value));
}

function sameStringArray(previous: string[], next: string[]) {
  return previous.length === next.length && previous.every((value, index) => next[index] === value);
}

function sameViewFilters(previous: FilterGroup, next: FilterGroup) {
  return sameRuleNodes(previous.topLevelRules ?? [], next.topLevelRules ?? [])
    && sameGroupNode(previous.advancedRoot ?? null, next.advancedRoot ?? null);
}

function sameRuleNodes(previous: Array<{ id: string; field: string; operator: string; value?: unknown; join?: "and" | "or" }>, next: Array<{ id: string; field: string; operator: string; value?: unknown; join?: "and" | "or" }>) {
  return previous.length === next.length
    && previous.every((rule, index) => {
      const candidate = next[index];
      if (!candidate) return false;
      return rule.id === candidate.id
        && rule.field === candidate.field
        && rule.operator === candidate.operator
        && rule.join === candidate.join
        && sameUnknownValue(rule.value, candidate.value);
    });
}

function sameGroupNode(previous: FilterGroupNode | null, next: FilterGroupNode | null): boolean {
  if (previous === next) return true;
  if (!previous || !next) return false;
  const previousChildren = Array.isArray(previous.children) ? previous.children : [];
  const nextChildren = Array.isArray(next.children) ? next.children : [];
  return previous.id === next.id
    && previous.op === next.op
    && previous.join === next.join
    && previousChildren.length === nextChildren.length
    && previousChildren.every((node, index) => sameFilterNode(node, nextChildren[index] ?? null));
}

function sameFilterNode(previous: FilterNode, next: FilterNode | null): boolean {
  if (!next) return false;
  if (previous.kind !== next.kind) return false;
  if (previous.kind === "group" && next.kind === "group") return sameGroupNode(previous, next);
  if (previous.kind === "rule" && next.kind === "rule") {
    return previous.id === next.id
      && previous.field === next.field
      && previous.operator === next.operator
      && previous.join === next.join
      && sameUnknownValue(previous.value, next.value);
  }
  return false;
}

function sameSortRules(previous: SortRule[], next: SortRule[]) {
  return previous.length === next.length && previous.every((rule, index) => {
    const candidate = next[index];
    return Boolean(candidate)
      && rule.id === candidate.id
      && rule.field === candidate.field
      && rule.direction === candidate.direction;
  });
}

function sameUnknownValue(previous: unknown, next: unknown): boolean {
  if (previous === next) return true;
  if (Array.isArray(previous) && Array.isArray(next)) {
    return previous.length === next.length && previous.every((value, index) => sameUnknownValue(value, next[index]));
  }
  return false;
}

function sameRelationIndexMap(previous: Record<string, Set<string> | null>, next: Record<string, Set<string> | null>) {
  const previousKeys = Object.keys(previous);
  const nextKeys = Object.keys(next);
  if (previousKeys.length !== nextKeys.length) return false;
  return previousKeys.every((key) => {
    const left = previous[key] ?? null;
    const right = next[key] ?? null;
    if (left === right) return true;
    if (!left || !right) return left === right;
    return sameSet(left, right);
  });
}

function sameRelationOptionMap(previous: Record<string, RelationOption[]>, next: Record<string, RelationOption[]>) {
  const previousKeys = Object.keys(previous);
  const nextKeys = Object.keys(next);
  if (previousKeys.length !== nextKeys.length) return false;
  return previousKeys.every((key) => {
    const left = previous[key] ?? [];
    const right = next[key] ?? [];
    return left.length === right.length && left.every((option, index) => {
      const candidate = right[index];
      return Boolean(candidate)
        && option.value === candidate.value
        && option.label === candidate.label
        && option.description === candidate.description;
    });
  });
}

function patchValidationSnapshotForChangedRelationFields({
  previousSnapshot,
  previousRelationIndexes,
  nextRelationIndexes,
  sourcePath,
  collectionPath,
  rows,
  collectionStore,
  fieldConfig,
  validationConfig,
}: {
  previousSnapshot: ValidationSnapshotType;
  previousRelationIndexes: Record<string, Set<string> | null>;
  nextRelationIndexes: Record<string, Set<string> | null>;
  sourcePath: string;
  collectionPath: string;
  rows: DataRecord[];
  collectionStore: CollectionStore | null;
  fieldConfig: ValidationFieldConfigType;
  validationConfig: ValidationRuleConfigType;
}) {
  const changedFields = getChangedRelationFields(previousRelationIndexes, nextRelationIndexes, sourcePath, collectionPath);
  if (!changedFields.length) return null;
  let nextSnapshot: ValidationSnapshotType | null = previousSnapshot;
  for (const fieldName of changedFields) {
    nextSnapshot = patchValidationSnapshotForField({
      previousSnapshot: nextSnapshot,
      invalidation: { type: "field", fieldName },
      rows,
      collectionStore,
      fieldConfig,
      relationIndexes: nextRelationIndexes,
      validationConfig,
      sourcePath,
      collectionPath,
    });
    if (!nextSnapshot) return null;
  }
  return nextSnapshot;
}

function getChangedRelationFields(
  previous: Record<string, Set<string> | null>,
  next: Record<string, Set<string> | null>,
  sourcePath: string,
  collectionPath: string,
) {
  const changedFields = new Set<string>();
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    const parsed = parseRelationKey(key);
    if (!parsed) continue;
    if (parsed.sourceFile !== sourcePath || parsed.sourceCollection !== collectionPath) continue;
    const left = previous[key] ?? null;
    const right = next[key] ?? null;
    const changed = left === right ? false : (!left || !right ? left !== right : !sameSet(left, right));
    if (!changed) continue;
    const topLevelField = parsed.fieldPath[0];
    if (topLevelField) changedFields.add(topLevelField);
  }
  return [...changedFields];
}

function configKey(path: string, collectionPath: string, fieldName: string, suffix: string) {
  return `data-editor:${path}:${collectionPath}:${fieldName}:${suffix}`;
}

function defaultEmptyValue(displayType?: FieldDisplayType) {
  if (displayType === "Checkbox") return false;
  if (displayType === "Multi-select") return [];
  if (displayType === "Backlink") return [];
  if (displayType === "Number") return null;
  if (displayType === "Relation") return null;
  return "";
}

function resolveDocumentCollection(model: DocumentModel, targetCollection?: string) {
  if (targetCollection && model.collections.some((collection) => collection.path === targetCollection)) return targetCollection;
  return model.collections[0]?.path ?? "$";
}

function inferViewFilterFieldType(fieldName: string, rows: DataRecord[], displayTypes: Record<string, FieldDisplayType>): FieldDisplayType {
  const sample = rows.find((row) => row[fieldName] !== undefined && row[fieldName] !== null)?.[fieldName]
    ?? rows.find((row) => row[fieldName] !== undefined)?.[fieldName];
  return resolveCompatibleDisplayType(displayTypes[fieldName], sample);
}

function buildValueFilterOptions(
  fieldName: string,
  rows: DataRecord[],
  fieldConfig: FieldViewConfig | undefined,
  fieldType: FieldDisplayType,
): MultiSelectOptionView[] {
  const options = new Map<string, MultiSelectOptionView>();
  const configuredOptions = fieldType === "Select" ? fieldConfig?.selectOptions : fieldConfig?.multiSelectOptions;
  for (const [value, option] of Object.entries(configuredOptions ?? {})) {
    options.set(value, { value, label: option.label, color: option.color });
  }
  for (const row of rows) {
    for (const value of valuesFromFilterSource(row[fieldName])) {
      if (!options.has(value)) options.set(value, { value, label: value, color: null });
    }
  }
  return [...options.values()];
}

function valuesFromFilterSource(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean);
  if (value == null || value === "") return [];
  return [String(value)];
}

const sidebarWidthStorageKey = "data-editor:sidebar-width";
const selectedViewProfileStorageKey = "data-editor:selected-view-profile";
const transientStatusStorageKey = "data-editor:transient-status";
const localProfileOptionValue = "__local__";
const minSidebarWidth = 180;
const maxSidebarWidth = 520;
const defaultSidebarWidth = 260;
const detailPanelWidthStorageKey = "data-editor:detail-panel-width";
const detailDocumentPanelOpenStorageKey = "data-editor:detail-document-panel-open";
const detailDocumentPanelWidthStorageKey = "data-editor:detail-document-panel-width";
const minDetailPanelWidth = 320;
const maxDetailPanelWidth = 920;
const defaultDetailPanelWidth = 400;
const minDetailDocumentPanelWidth = 280;
const defaultDetailDocumentPanelWidth = 360;

function readSidebarWidth() {
  const stored = Number(localStorage.getItem(sidebarWidthStorageKey));
  return clampSidebarWidth(Number.isFinite(stored) && stored > 0 ? stored : defaultSidebarWidth);
}

function readDetailPanelWidth() {
  const stored = Number(localStorage.getItem(detailPanelWidthStorageKey));
  return clampDetailPanelWidth(Number.isFinite(stored) && stored > 0 ? stored : defaultDetailPanelWidth);
}

function readDetailDocumentPanelOpen() {
  const stored = localStorage.getItem(detailDocumentPanelOpenStorageKey);
  if (stored === "1") return true;
  if (stored === "0") return false;
  return false;
}

function readDetailDocumentPanelWidth() {
  const stored = Number(localStorage.getItem(detailDocumentPanelWidthStorageKey));
  return clampDetailDocumentPanelWidth(Number.isFinite(stored) && stored > 0 ? stored : defaultDetailDocumentPanelWidth);
}

function rememberTransientStatus(message: string) {
  window.sessionStorage.setItem(transientStatusStorageKey, message);
}

function consumeTransientStatus() {
  return window.sessionStorage.getItem(transientStatusStorageKey) ?? "";
}

function shouldRetryWithFallbackFile(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes("allowlist") || message.includes("Unknown data source");
}

function clampSidebarWidth(width: number) {
  return Math.min(maxSidebarWidth, Math.max(minSidebarWidth, Math.round(width)));
}

function clampDetailPanelWidth(width: number) {
  return Math.min(maxDetailPanelWidth, Math.max(minDetailPanelWidth, Math.round(width)));
}

function clampDetailDocumentPanelWidth(width: number) {
  return Math.max(minDetailDocumentPanelWidth, Math.round(width));
}

function cloneDataRoot<T>(value: T): T {
  return value == null ? value : structuredClone(value);
}

function emptyUserViewProfile(): UserViewProfile {
  return {
    sidebarWidth: null,
    detailPanelWidth: null,
    detailDocumentPanelOpen: null,
    detailDocumentPanelWidth: null,
    favoriteSharedViewIconIds: [],
    fileOrder: [],
    sidebarTree: serializeSidebarTreeState(cloneSidebarTreePreferences(), false),
    lastActiveViews: {},
    viewDrafts: {},
    viewOrderDrafts: {},
    sharedViewCollaborationMode: "team",
    viewLayouts: {},
    collections: {},
  };
}

function normalizeUserViewProfile(profile: Partial<UserViewProfile> | null | undefined): UserViewProfile {
  if (!profile || typeof profile !== "object") return emptyUserViewProfile();
  return {
    sidebarWidth: Number.isFinite(profile.sidebarWidth) ? Number(profile.sidebarWidth) : null,
    detailPanelWidth: Number.isFinite(profile.detailPanelWidth) ? Number(profile.detailPanelWidth) : null,
    detailDocumentPanelOpen: typeof profile.detailDocumentPanelOpen === "boolean" ? profile.detailDocumentPanelOpen : null,
    detailDocumentPanelWidth: Number.isFinite(profile.detailDocumentPanelWidth) ? Number(profile.detailDocumentPanelWidth) : null,
    favoriteSharedViewIconIds: Array.isArray(profile.favoriteSharedViewIconIds)
      ? profile.favoriteSharedViewIconIds.filter((value): value is SharedViewIconId => typeof value === "string")
      : [],
    fileOrder: Array.isArray(profile.fileOrder) ? [...profile.fileOrder] : [],
    sidebarTree: cloneStoredSidebarTreeState(profile.sidebarTree),
    lastActiveViews: { ...(profile.lastActiveViews ?? {}) },
    viewDrafts: { ...(profile.viewDrafts ?? {}) },
    viewOrderDrafts: { ...(profile.viewOrderDrafts ?? {}) },
    sharedViewCollaborationMode: profile.sharedViewCollaborationMode === "personal" ? "personal" : "team",
    structureDrafts: Object.fromEntries(Object.entries(profile.structureDrafts ?? {}).map(([key, draft]) => [
      key,
      {
        items: Array.isArray(draft?.items)
          ? draft.items.map((item) => item.kind === "group"
            ? {
              kind: "group",
              groupId: item.groupId,
              ...(item.name ? { name: item.name } : {}),
              ...(item.icon ? { icon: item.icon } : {}),
              viewIds: [...item.viewIds],
            }
            : { kind: "view", viewId: item.viewId })
          : [],
      },
    ])),
    ...(profile.appearance ? { appearance: cloneUiPreferences(profile.appearance) } : {}),
    viewLayouts: Object.fromEntries(Object.entries(profile.viewLayouts ?? {}).map(([key, views]) => [
      key,
      Object.fromEntries(Object.entries(views ?? {}).map(([viewId, value]) => [
        viewId,
        {
          hidden: [...(value?.hidden ?? [])],
          wrapped: [...(value?.wrapped ?? [])],
          order: [...(value?.order ?? [])],
          detailOrder: [...(value?.detailOrder ?? [])],
          widths: { ...(value?.widths ?? {}) },
          ...(value?.overrides ? { overrides: cloneLayoutOverrides(value.overrides) } : {}),
        },
      ])),
    ])),
    collections: { ...(profile.collections ?? {}) },
  };
}

function cloneLayoutOverrides(value?: UserViewLayoutState["overrides"]) {
  if (!value) return undefined;
  const next: UserViewLayoutState["overrides"] = {};
  for (const key of ["hidden", "wrapped", "order", "detailOrder"] as const) {
    if (value[key] === true) next[key] = true;
  }
  return Object.keys(next).length ? next : undefined;
}

function resolveUiPreferences(appearance?: UserViewProfile["appearance"]) {
  return normalizeUiPreferences(appearance ?? readLocalUiPreferences(window.localStorage));
}

function emptySharedViewsConfig(): SharedViewsConfig {
  return {
    version: 1,
    collections: {},
  };
}

function hasSharedDrafts(draftState: SharedViewDraftState) {
  return Object.values(draftState.viewDrafts).some((views) => Object.keys(views).length > 0)
    || Object.values(draftState.viewOrderDrafts).some((order) => order.length > 0)
    || Object.values(draftState.structureDrafts ?? {}).some((draft) => Array.isArray(draft?.items) && draft.items.length > 0);
}

function collectDraftCollectionKeys(draftState: SharedViewDraftState) {
  return [...new Set([
    ...Object.keys(draftState.viewDrafts ?? {}),
    ...Object.keys(draftState.viewOrderDrafts ?? {}),
    ...Object.keys(draftState.structureDrafts ?? {}),
  ])];
}

function clearCollectionSharedDrafts(draftState: SharedViewDraftState, collectionKey: string): SharedViewDraftState {
  const nextLastActiveViews = { ...draftState.lastActiveViews };
  const nextViewDrafts = { ...draftState.viewDrafts };
  const nextViewOrderDrafts = { ...draftState.viewOrderDrafts };
  const nextStructureDrafts = { ...(draftState.structureDrafts ?? {}) };
  delete nextViewDrafts[collectionKey];
  delete nextViewOrderDrafts[collectionKey];
  delete nextStructureDrafts[collectionKey];
  return {
    lastActiveViews: nextLastActiveViews,
    viewDrafts: nextViewDrafts,
    viewOrderDrafts: nextViewOrderDrafts,
    structureDrafts: nextStructureDrafts,
  };
}

function resolveSharedViewCollaborationMode(profileName: string | null, profile: UserViewProfile | null) {
  if (!profileName) return "team" as const;
  return profile?.sharedViewCollaborationMode === "personal" ? "personal" : "team";
}

function emptyProjectViewConfig(): ViewConfig {
  return {
    fields: {},
    titleFields: {},
    documentFiles: {},
    documentFields: {},
    primaryKeys: {},
    backlinks: {},
    relations: {},
    relationsVersion: currentRelationsVersion,
  };
}

function cloneViewConfig(config: ViewConfig): ViewConfig {
  return {
    fields: Object.fromEntries(Object.entries(config.fields).map(([key, value]) => [
      key,
      {
        type: value.type,
        selectOptions: { ...value.selectOptions },
        multiSelectOptions: { ...value.multiSelectOptions },
        ...(value.presentation ? { presentation: { ...value.presentation } } : {}),
      },
    ])),
    titleFields: { ...config.titleFields },
    documentFiles: Object.fromEntries(Object.entries(config.documentFiles ?? {}).map(([key, value]) => [key, { docRoot: value.docRoot }])),
    documentFields: Object.fromEntries(Object.entries(config.documentFields ?? {}).map(([key, value]) => [key, { enabled: value.enabled }])),
    primaryKeys: { ...config.primaryKeys },
    backlinks: Object.fromEntries(Object.entries(config.backlinks).map(([key, value]) => [
      key,
      {
        sourceRelation: value.sourceRelation,
        displayMode: value.displayMode,
      },
    ])),
    relations: cloneRelationConfigs(config.relations),
    relationsVersion: config.relationsVersion,
  };
}

function cloneRelationConfigs(relations: Record<string, RelationConfig>) {
  return Object.fromEntries(Object.entries(relations).map(([key, value]) => [
    key,
    {
      targetFile: value.targetFile,
      targetCollection: value.targetCollection,
      targetKey: value.targetKey,
      mode: value.mode,
      titleFields: [...value.titleFields],
      allowMissing: value.allowMissing,
    },
  ]));
}

function parseConfigKey(value: string) {
  const parts = String(value).split(":");
  if (parts.length < 3) return null;
  const [file, collection, ...fieldParts] = parts;
  const field = fieldParts.join(":");
  if (!file || !collection || !field) return null;
  return { file, collection, field };
}

function cloneSidebarTreePreferences(value?: unknown): SidebarTreePreferences {
  const normalized = buildSidebarTreePreferences(value as Record<string, unknown> | undefined) as SidebarTreePreferences;
  return {
    childOrderByParent: Object.fromEntries(
      Object.entries(normalized.childOrderByParent).map(([parentId, order]) => [parentId, [...order]]),
    ) as Record<string, string[]>,
    expandedNodeIds: [...normalized.expandedNodeIds],
  };
}

function hasExplicitExpandedNodeIds(value?: unknown) {
  return Boolean(
    value
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.prototype.hasOwnProperty.call(value, "expandedNodeIds")
    && Array.isArray((value as { expandedNodeIds?: unknown }).expandedNodeIds),
  );
}

function serializeSidebarTreeState(value?: unknown, explicitExpandedNodeIds = hasExplicitExpandedNodeIds(value)) {
  const normalized = cloneSidebarTreePreferences(value);
  const result: Record<string, unknown> = {};
  if (Object.keys(normalized.childOrderByParent).length > 0) {
    result.childOrderByParent = Object.fromEntries(
      Object.entries(normalized.childOrderByParent).map(([parentId, order]) => [parentId, [...order]]),
    );
  }
  if (explicitExpandedNodeIds) result.expandedNodeIds = [...normalized.expandedNodeIds];
  return result as UserViewProfile["sidebarTree"];
}

function cloneStoredSidebarTreeState(value?: unknown) {
  return serializeSidebarTreeState(value, hasExplicitExpandedNodeIds(value));
}

function hasSidebarTreeChildOrder(value?: unknown) {
  return Object.keys(cloneSidebarTreePreferences(value).childOrderByParent).length > 0;
}

function flattenSidebarTreeFiles(nodes: SidebarTreeNodeLike[]) {
  const result: DataFile[] = [];
  for (const node of nodes) {
    if (node.kind === "file" && node.file) {
      result.push(node.file);
      continue;
    }
    if (Array.isArray(node.children)) {
      result.push(...flattenSidebarTreeFiles(node.children));
    }
  }
  return result;
}

function deriveSidebarTreePreferencesFromFileOrder(
  files: DataFile[],
  fileOrder: string[],
  basePreferences?: unknown,
): SidebarTreePreferences {
  const normalizedBasePreferences = cloneSidebarTreePreferences(basePreferences);
  const order = normalizeFileOrder(files, fileOrder);
  if (!order.length) return cloneSidebarTreePreferences(normalizedBasePreferences);
  const orderIndex = new Map(order.map((path, index) => [path, index]));
  const childOrderByParent: Record<string, string[]> = {};
  const tree = buildSidebarTree(files) as SidebarTreeNodeLike[];

  function visit(node: SidebarTreeNodeLike) {
    if (!Array.isArray(node.children) || node.children.length === 0) return;
    for (const child of node.children) visit(child);
    const orderedFileChildren = node.children
      .filter((child) => child.kind === "file" && child.filePath)
      .map((child, index) => ({
        child,
        index,
        rank: orderIndex.get(child.filePath ?? "") ?? Number.POSITIVE_INFINITY,
      }))
      .sort((left, right) => left.rank - right.rank || left.index - right.index)
      .map(({ child }) => child.id);
    let fileChildIndex = 0;
    childOrderByParent[node.id] = node.children.map((child) => {
      if (child.kind !== "file") return child.id;
      const nextFileId = orderedFileChildren[fileChildIndex];
      fileChildIndex += 1;
      return nextFileId ?? child.id;
    });
  }

  for (const node of tree) visit(node);

  return {
    childOrderByParent,
    expandedNodeIds: [...normalizedBasePreferences.expandedNodeIds],
  };
}

function resolveActiveSidebarPreferences(
  files: DataFile[],
  profileName: string | null | undefined,
  profile: Pick<UserViewProfile, "fileOrder" | "sidebarTree"> | null | undefined,
  localStorage: Storage,
) {
  const legacyFileOrder = profileName ? [...(profile?.fileOrder ?? [])] : readLocalFileOrder(localStorage);
  const rawSidebarTree = profileName ? profile?.sidebarTree : readRawLocalSidebarTreePreferences(localStorage);
  return {
    hasExplicitExpandedNodeIds: hasExplicitExpandedNodeIds(rawSidebarTree),
    legacyFileOrder,
    sidebarTree: resolveSidebarTreePreferences(files, rawSidebarTree, legacyFileOrder),
  };
}

function buildResolvedSidebarTree(
  files: DataFile[],
  profileName: string | null | undefined,
  profile: Pick<UserViewProfile, "fileOrder" | "sidebarTree"> | null | undefined,
  localStorage: Storage,
) {
  return applySidebarTreePreferences(
    buildSidebarTree(files),
    resolveActiveSidebarPreferences(files, profileName, profile, localStorage).sidebarTree,
  );
}

function resolveSidebarTreePreferences(
  files: DataFile[],
  sidebarTree: unknown,
  legacyFileOrder: string[],
) {
  if (hasSidebarTreeChildOrder(sidebarTree)) return cloneSidebarTreePreferences(sidebarTree);
  return deriveSidebarTreePreferencesFromFileOrder(files, legacyFileOrder, sidebarTree);
}

function insertViewIdAfter(viewIds: string[], sourceViewId: string, targetViewId: string) {
  const normalized = viewIds.filter((viewId, index) => viewId && viewIds.indexOf(viewId) === index && viewId !== targetViewId);
  const sourceIndex = normalized.indexOf(sourceViewId);
  if (sourceIndex < 0) return [...normalized, targetViewId];
  normalized.splice(sourceIndex + 1, 0, targetViewId);
  return normalized;
}

function buildProfileFromCurrentView(
  path: string | null,
  collectionPath: string,
  fieldConfig: FieldConfig,
  viewId: string | null,
  sidebarWidth: number,
  detailPanelWidth: number,
  detailDocumentPanelOpen: boolean,
  detailDocumentPanelWidth: number,
  fileOrder: string[],
  sidebarTree: UserViewProfile["sidebarTree"],
  appearance: UiPreferences,
): UserViewProfile {
  if (!path) {
    return {
      sidebarWidth,
      detailPanelWidth,
      detailDocumentPanelOpen,
      detailDocumentPanelWidth,
      fileOrder: [...fileOrder],
      sidebarTree: cloneStoredSidebarTreeState(sidebarTree),
      lastActiveViews: {},
      viewDrafts: {},
      viewOrderDrafts: {},
      appearance: cloneUiPreferences(appearance),
      viewLayouts: {},
      collections: {},
    };
  }
  const collectionKey = collectionConfigKey(path, collectionPath);
  const globalDetailOrder = [...fieldConfig.detailOrder];
  const activeViewLayout = {
    hidden: [...fieldConfig.hidden],
    wrapped: [...fieldConfig.wrapped],
    order: [...fieldConfig.order],
    detailOrder: viewId === "all" ? globalDetailOrder : [],
    widths: { ...fieldConfig.widths },
  };
  return {
    sidebarWidth,
    detailPanelWidth,
    detailDocumentPanelOpen,
    detailDocumentPanelWidth,
    fileOrder: [...fileOrder],
    sidebarTree: cloneStoredSidebarTreeState(sidebarTree),
    lastActiveViews: viewId ? { [collectionKey]: viewId } : {},
    viewDrafts: {},
    viewOrderDrafts: {},
    appearance: cloneUiPreferences(appearance),
    viewLayouts: viewId ? {
      [collectionKey]: {
        ...(viewId === "all" ? {} : {
          all: {
            hidden: [],
            wrapped: [],
            order: [],
            detailOrder: globalDetailOrder,
            widths: {},
          },
        }),
        [viewId]: activeViewLayout,
      },
    } : {},
    collections: viewId ? {
      [collectionKey]: {
        hidden: [...fieldConfig.hidden],
        wrapped: [...fieldConfig.wrapped],
        order: [...fieldConfig.order],
        detailOrder: globalDetailOrder,
        widths: { ...fieldConfig.widths },
      },
    } : {},
  };
}

function addUnique(values: string[], nextValue: string) {
  return values.includes(nextValue) ? values : [...values, nextValue];
}

function fieldViewConfigKey(path: string | null, collectionPath: string, fieldName: string) {
  if (!path) return null;
  return `${path}:${collectionPath}:${fieldName}`;
}

function buildFieldViewConfigs(path: string | null, collectionPath: string, model: DocumentModel, viewConfig: ViewConfig, classified = getCollectionFields(model, collectionPath)) {
  const result: Record<string, ViewConfig["fields"][string]> = {};
  const fields = [...classified.main, ...classified.nested];
  for (const fieldName of fields) {
    const key = fieldViewConfigKey(path, collectionPath, fieldName);
    result[fieldName] = key ? (viewConfig.fields[key] ?? emptyFieldViewConfig()) : emptyFieldViewConfig();
  }
  return result;
}

function emptyFieldViewConfig(): FieldViewConfig {
  return {
    selectOptions: {} as FieldViewConfig["selectOptions"],
    multiSelectOptions: {} as FieldViewConfig["multiSelectOptions"],
  };
}

function ensureFieldViewConfig(config: ViewConfig, key: string) {
  config.fields[key] ??= emptyFieldViewConfig();
  return config.fields[key];
}

function collectSingleSelectValues(rows: DataRecord[], fieldName: string) {
  const values: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const raw = row[fieldName];
    if (raw == null) continue;
    const value = String(raw).trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    values.push(value);
  }
  return values;
}

function readErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") return error.message;
  return null;
}
