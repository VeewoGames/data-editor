import { readJson } from '../api/read-coordinator.mjs';
import type { InlineTemplateDefinition } from './useInlineTemplateDefinitions';
import { InlineTemplateField } from "./InlineTemplateField";
import { canEditNestedField, fieldWritePolicyMatchesRow } from "../field-write-policy-match.mjs";
import { generatedFieldState } from "../view/derived-field-projection.mjs";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { icons, readSharedViewIconComponent, sharedViewFallbackIcon } from "../components/icons";
import { RelationBacklinksPanel } from "../components/RelationBacklinksPanel";
import type { EntryActionRule, SaveDocumentsResult } from "../api/client";
import type { DataRecord } from "../model/documentModel";
import type { FieldDisplayType } from "../model/fieldTypes";
import { defaultTypeFor } from "../model/fieldTypes";
import type { RelationOption } from "../model/relations";
import { buildRelationKey } from "../model/relationPath";
import { getRecordTitle } from "../model/titleField";
import type { ValidationIssue } from "../model/validation";
import { MultiSelectCellEditor } from "../table/MultiSelectCellEditor";
import { forwardOptionFieldSurfaceClick, type OptionFieldDraftCommit } from "../table/OptionFieldEditor";
import { RelationCellEditor } from "../table/RelationCellEditor";
import { SelectCellEditor } from "../table/SelectCellEditor";
import { chipStyleForValue } from "../table/chipColors";
import type { FieldViewConfig, MultiSelectOptionView, RelationConfig } from "../model/viewConfig";
import { checkboxCheckedStyle } from "../model/checkbox-presentation.mjs";
import type { PrimaryKeyImpact, PrimaryKeySyncPlan, RelationBacklink } from "../model/relationMaintenance";
import { buildMultiSelectFieldConfigFromRows, buildSingleSelectFieldConfigFromRows } from "../multiselect-config.mjs";
import { FieldTypeIcon } from "../components/FieldTypeIcon";
import { resolveValidationIssue } from "../validation/issue-lookup.mjs";
import type { ValidationSnapshot } from "../validation/issue-map";
import { StableTextInput, StableTextarea, type ActiveTextEditorHandle, type ActiveTextEditorRegistrar, type StableTextInputHandle } from "../editing";
import { AutoSizeTextarea } from "./AutoSizeTextarea";
import { DocumentPanel, type DocumentPanelSnapshot } from "./DocumentPanel";
import { NodeEditorHost } from "./NodeEditorHost";
import type { ResolveNestedNodeSchemaContext, ResolveNestedNodeSchemaResult } from "./node-schema";
import type { NestedSchemaCapabilityResolver } from "./nested-schema-capability";
import { mergeDetailFieldOrder } from "../model/document-field-state.mjs";
import { parseNumberDraft, sanitizeNumberDraft } from "../editing/number-draft";
import { isPersistentEntryIdField } from "../model/persistent-entry-id.mjs";
import { formatEntryActionElapsedDuration } from "../entry-action-duration";

export type DetailSnapshot = {
  open: boolean;
  panelWidth: number;
  documentPanel: DocumentPanelSnapshot;
  row: DataRecord | null;
  allRows: DataRecord[];
  rowId: string | null;
  sourceRowIndex: number | null;
  rowCount: number;
  visibleRowPosition: number | null;
  previousRowTarget: { sourceRowIndex: number; rowId: string | null } | null;
  nextRowTarget: { sourceRowIndex: number; rowId: string | null } | null;
  sourcePath: string | null;
  dataSourceId: string | null;
  dataSourcePath: string | null;
  collectionPath: string;
  titleField: string | null;
  primaryKeyField: string | null;
  detailOrder: string[];
  displayTypes: Record<string, FieldDisplayType>;
  fieldViewConfigs: Record<string, FieldViewConfig>;
  validation: ValidationSnapshot;
  relationOptions: Record<string, RelationOption[]>;
  relationConfigs?: Record<string, RelationConfig>;
  relationBacklinks: RelationBacklink[];
  primaryKeyImpacts: Record<string, PrimaryKeyImpact>;
  primaryKeySyncPlan: PrimaryKeySyncPlan | null;
  primaryKeySyncResult: SaveDocumentsResult | null;
  commandSaving: boolean;
  entryActions: EntryActionRule[];
  entryActionRunningId: string | null;
  entryActionErrorMessage: string | null;
  entryActionStatus: {
    actionId: string;
    runId?: string | null;
    startedAt?: string | null;
    phase?: string | null;
    tone: "running" | "success" | "warning" | "error";
    title: string;
    detail: string | null;
    output?: string | null;
  } | null;
};

export type DetailEntryActionStatus = NonNullable<DetailSnapshot["entryActionStatus"]>;

type DetailPanelProps = {
  projectId?: string | null;
  inlineTemplates?: InlineTemplateDefinition[];
  snapshot: DetailSnapshot;
  nestedSchemaResolver?: NestedSchemaCapabilityResolver | null;
  initialNestedTarget: {
    fieldName: string;
    requestKey: number;
  } | null;
  onConsumeInitialNestedTarget: (requestKey: number) => void;
  onCommitMultiSelectDraft: (fieldName: string, patch: OptionFieldDraftCommit) => void;
  onCommitSelectDraft: (fieldName: string, patch: OptionFieldDraftCommit) => void;
  onOpenBacklink: (backlink: RelationBacklink) => void;
  onRequestSyncSave: () => void;
  onClearEntryActionStatus: (status: DetailEntryActionStatus) => void;
  onOpenRelationTarget: (config: RelationConfig, value: string | number) => void;
  onSelectRow: (rowId: string | null, sourceRowIndex?: number | null) => void;
  onClose: () => void;
  onPanelWidthChange: (width: number) => void;
  onPanelWidthCommit: (width: number) => void;
  onToggleDocumentPanel: (fieldName?: string) => void;
  onCloseDocumentPanel: () => void;
  onDocumentPanelWidthChange: (width: number) => void;
  onDocumentPanelWidthCommit: (width: number) => void;
  onEditField: (fieldName: string, value: unknown) => void;
  onReorderFields: (nextOrder: string[]) => void;
  onRunEntryAction: (actionId: string) => void;
  onRegisterActiveTextEditor?: ActiveTextEditorRegistrar;
};

type SelectOptionsByField = Record<string, MultiSelectOptionView[]>;

type NestedPanelState = {
  rootField: string;
  path: Array<string | number>;
  title: string;
  selectedIndex: number | null;
  schemaContextValue?: Record<string, unknown> | null;
};

export function DetailPanel({
  projectId,
  inlineTemplates = [],
  snapshot,
  nestedSchemaResolver = null,
  initialNestedTarget,
  onConsumeInitialNestedTarget,
  onCommitMultiSelectDraft,
  onCommitSelectDraft,
  onOpenBacklink,
  onRequestSyncSave,
  onClearEntryActionStatus,
  onOpenRelationTarget,
  onSelectRow,
  onClose,
  onPanelWidthChange,
  onPanelWidthCommit,
  onToggleDocumentPanel,
  onCloseDocumentPanel,
  onDocumentPanelWidthChange,
  onDocumentPanelWidthCommit,
  onEditField,
  onReorderFields,
  onRunEntryAction,
  onRegisterActiveTextEditor,
}: DetailPanelProps) {
  const {
    open,
    panelWidth,
    documentPanel,
    row,
    allRows,
    rowId,
    sourceRowIndex,
    rowCount,
    visibleRowPosition,
    previousRowTarget,
    nextRowTarget,
    sourcePath,
    dataSourceId,
    dataSourcePath,
    collectionPath,
    titleField,
    primaryKeyField,
    detailOrder,
    displayTypes,
    fieldViewConfigs,
    validation,
    relationOptions,
    relationConfigs,
    relationBacklinks,
    primaryKeyImpacts,
    primaryKeySyncPlan,
    primaryKeySyncResult,
    commandSaving,
    entryActions,
    entryActionRunningId,
    entryActionErrorMessage,
    entryActionStatus,
  } = snapshot;
  const resolveNodeSchema = (context: ResolveNestedNodeSchemaContext): ResolveNestedNodeSchemaResult => (
    nestedSchemaResolver?.resolve({
        dataSourceId: dataSourceId ?? "",
        path: dataSourcePath ?? "",
        sourcePath: context.sourcePath,
        collectionPath: context.collectionPath,
        rootField: context.rootField,
        nestedPath: context.nestedPath,
        value: context.value,
        contextValue: context.contextValue,
      }) ?? { kind: "unsupported", lookupKey: "nested-schema-capability:missing", reason: "No nested schema capability is available for this value." } as ResolveNestedNodeSchemaResult
  );
  type WritePolicy = {file:string;collection:string;requiresFields:string[];fields:string[];rowSelector?:{primaryKeyField:string;values:Array<string|number>}};
  const [policyState, setPolicyState] = useState<{projectId:string|null|undefined;policies:WritePolicy[]}|null>(null);
  const writePolicies = policyState && policyState.projectId === projectId ? policyState.policies : null;
  useEffect(() => {
    let active = true;
    const controller=new AbortController();
    setPolicyState(null);
    readJson(`/api/field-write-policy${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`,{signal:controller.signal}).then(d => {if (active && Array.isArray(d?.policies)) setPolicyState({projectId,policies:d.policies});}).catch(() => {if (active) setPolicyState(null);});
    return () => {active = false;controller.abort();};
  }, [projectId]);
  const protectedFields = new Set((writePolicies ?? []).filter(p => p.file === sourcePath && p.collection === collectionPath && fieldWritePolicyMatchesRow(p, row)).flatMap(p => p.fields));
  const nestedPermissionRef = useRef({ row, ready: writePolicies !== null, protectedFields });
  nestedPermissionRef.current = { row, ready: writePolicies !== null, protectedFields };
  const nestedEditable = (rootField: string) => canEditNestedField(nestedPermissionRef.current, row, rootField);
  const panelRef = useRef<HTMLElement | null>(null);
  const documentPanelRef = useRef<HTMLElement | null>(null);
  const nestedPanelRef = useRef<HTMLElement | null>(null);
  const tertiaryPanelRef = useRef<HTMLElement | null>(null);
  const consumedInitialNestedRequestKeyRef = useRef<number | null>(null);
  const propertyItemRefs = useRef<Record<string, HTMLElement | null>>({});
  const [nestedStack, setNestedStack] = useState<NestedPanelState[]>([]);
  const [pressedField, setPressedField] = useState<string | null>(null);
  const [dragState, setDragState] = useState<{
    field: string;
    startOrder: string[];
    targetIndex: number;
    restOrder: string[];
    ghostTop: number;
    ghostLeft: number;
    ghostWidth: number;
    ghostHeight: number;
  } | null>(null);

  const lastOpenedRow = useRef(rowId);
  useEffect(() => {
    if (!open || lastOpenedRow.current === rowId) return;
    lastOpenedRow.current = rowId;
    panelRef.current?.scrollTo({ top: 0 });
    nestedPanelRef.current?.scrollTo({ top: 0 });
  }, [rowId, open]);

  useEffect(() => {
    setNestedStack(stack => stack.length ? [] : stack);
  }, [rowId, open]);

  useEffect(() => {
    if (!initialNestedTarget) return;
    if (!open || !row) return;
    if (consumedInitialNestedRequestKeyRef.current === initialNestedTarget.requestKey) return;
    consumedInitialNestedRequestKeyRef.current = initialNestedTarget.requestKey;
    const nestedValue = row[initialNestedTarget.fieldName];
    if (Array.isArray(nestedValue)) {
      setNestedStack([{
        rootField: initialNestedTarget.fieldName,
        path: [],
        title: `${fieldViewConfigs[initialNestedTarget.fieldName]?.presentation?.label ?? initialNestedTarget.fieldName} - ${nestedValue.length} 条`,
        selectedIndex: null,
      }]);
      onConsumeInitialNestedTarget(initialNestedTarget.requestKey);
      return;
    }
    if (isPlainObjectValue(nestedValue)) {
      setNestedStack([{
        rootField: initialNestedTarget.fieldName,
        path: [],
        title: `${fieldViewConfigs[initialNestedTarget.fieldName]?.presentation?.label ?? initialNestedTarget.fieldName} - ${Object.keys(nestedValue).length} 字段`,
        selectedIndex: null,
      }]);
      onConsumeInitialNestedTarget(initialNestedTarget.requestKey);
      return;
    }
    setNestedStack([]);
    onConsumeInitialNestedTarget(initialNestedTarget.requestKey);
  }, [initialNestedTarget, onConsumeInitialNestedTarget, open, row]);

  useEffect(() => {
    setPressedField(null);
    setDragState(null);
  }, [rowId, detailOrder]);

  useEffect(() => {
    if (!open) return;

    function handleOutsidePointerDown(event: PointerEvent) {
      if (event.button !== 0) return;
      if (document.body.classList.contains("is-resizing-detail-panel")) return;
      if (document.body.classList.contains("is-resizing-detail-document-panel")) return;
      if (document.body.classList.contains("is-dragging-detail-property")) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target)) return;
      if (documentPanelRef.current?.contains(target)) return;
      if (nestedPanelRef.current?.contains(target)) return;
      if (tertiaryPanelRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(".searchable-picker-content, .select-content, .option-field-popover-shell")) return;
      onClose();
    }

    window.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      window.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [open, onClose]);

  const activeNested = nestedStack.at(-1) ?? null;
  const activeArrayNestedIndex = useMemo(() => {
    if (!row || nestedStack.length === 0) return -1;
    for (let index = nestedStack.length - 1; index >= 0; index -= 1) {
      const entry = nestedStack[index];
      const value = getValueAtPath(row[entry.rootField], entry.path);
      if (Array.isArray(value)) return index;
    }
    return -1;
  }, [nestedStack, row]);
  const activeArrayNested = activeArrayNestedIndex >= 0 ? nestedStack[activeArrayNestedIndex] ?? null : null;
  const activeArrayValue = useMemo(() => {
    if (!row || !activeArrayNested) return null;
    const value = getValueAtPath(row[activeArrayNested.rootField], activeArrayNested.path);
    return Array.isArray(value) ? value : null;
  }, [activeArrayNested, row]);
  const activeArraySelectedItem = activeArrayNested && activeArrayValue && activeArrayNested.selectedIndex != null
    ? activeArrayValue[activeArrayNested.selectedIndex] ?? null
    : null;
  const activeArraySelectedItemSchema = activeArrayNested
    && activeArrayValue
    && activeArrayNested.selectedIndex != null
    && isPlainObjectValue(activeArraySelectedItem)
    ? resolveNodeSchema({
      sourcePath,
      collectionPath,
      rootField: activeArrayNested.rootField,
      nestedPath: [...activeArrayNested.path, activeArrayNested.selectedIndex],
      value: activeArraySelectedItem,
      contextValue: null,
    })
    : null;
  const activeNestedIsArrayRail = activeArrayNestedIndex >= 0 && activeArrayNestedIndex === nestedStack.length - 1;
  const tertiaryNested = activeArrayNestedIndex >= 0 && !activeNestedIsArrayRail ? activeNested : null;
  const tertiaryPanelOpen = Boolean(
    tertiaryNested
    || (activeArrayNested && activeArrayNested.selectedIndex != null && activeArraySelectedItem != null),
  );
  const primaryPanelStyle = useMemo(
    () => ({
      "--detail-panel-width": `${panelWidth}px`,
      "--detail-document-panel-width": `${documentPanel.width}px`,
      "--detail-secondary-width": `${activeNested ? 360 : 0}px`,
      "--detail-tertiary-width": `${tertiaryPanelOpen ? 360 : 0}px`,
    }) as CSSProperties,
    [panelWidth, documentPanel.width, activeNested, tertiaryPanelOpen],
  );
  const activeNestedValue = useMemo(() => {
    if (!row || !activeNested) return null;
    return getValueAtPath(row[activeNested.rootField], activeNested.path);
  }, [row, activeNested]);
  const title = row ? getRecordTitle(row, titleField ? [titleField] : [], sourceRowIndex ?? null) : null;
  const currentRow = row ?? ({} as DataRecord);
  function nestedParent(entry: NestedPanelState) {
    const parent = getValueAtPath(currentRow[entry.rootField], entry.path.slice(0, -1));
    return entry.path.length && isPlainObjectValue(parent) ? parent : entry.schemaContextValue ?? null;
  }
  const canGoPrevious = previousRowTarget != null;
  const canGoNext = nextRowTarget != null;
  const entryActionsBusy = entryActionRunningId != null;
  const [entryActionClockMs, setEntryActionClockMs] = useState(() => Date.now());
  const entryActionElapsed = entryActionStatus?.tone === "running"
    ? formatEntryActionElapsedDuration(entryActionStatus.startedAt, entryActionClockMs)
    : null;
  useEffect(() => {
    if (entryActionStatus?.tone !== "running" || !entryActionStatus.startedAt) return;
    setEntryActionClockMs(Date.now());
    const timer = window.setInterval(() => setEntryActionClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [entryActionStatus?.startedAt, entryActionStatus?.tone]);
  const primaryClassName = `detail-panel primary ${open ? "open" : ""} ${activeNested ? "with-secondary" : ""} ${tertiaryPanelOpen ? "with-tertiary" : ""} ${documentPanel.open ? "with-document" : ""}`;
  const naturalFieldOrder = useMemo(
    () => row ? mergeDetailFieldOrder(row, Object.keys(fieldViewConfigs), displayTypes) : [],
    [displayTypes, fieldViewConfigs, row],
  );
  const baseFieldOrder = dragState?.startOrder ?? orderDetailFields(naturalFieldOrder, detailOrder);
  const orderedFields = dragState ? baseFieldOrder : [...baseFieldOrder.filter(key=>inlineTemplates.some(item=>item.field===key)&&row?.[key]&&typeof row[key]==='object'),...baseFieldOrder.filter(key=>!inlineTemplates.some(item=>item.field===key)||!row?.[key]||typeof row[key]!=='object')];
  const selectOptionsByField = useMemo<SelectOptionsByField>(() => {
    if (!row) return {};
    const result: SelectOptionsByField = {};
    for (const key of naturalFieldOrder) {
      const displayType = displayTypes[key] ?? defaultTypeFor(row[key]);
      if (displayType !== "Select") continue;
      result[key] = buildSingleSelectFieldConfigFromRows(allRows, key, fieldViewConfigs[key]).options;
    }
    return result;
  }, [allRows, displayTypes, fieldViewConfigs, naturalFieldOrder, row]);
  const multiSelectOptionsByField = useMemo(() => {
    if (!row) return {};
    const result: Record<string, { options: MultiSelectOptionView[]; optionMap: Record<string, MultiSelectOptionView> }> = {};
    for (const key of naturalFieldOrder) {
      const displayType = displayTypes[key] ?? defaultTypeFor(row[key]);
      if (displayType !== "Multi-select") continue;
      result[key] = buildMultiSelectFieldConfigFromRows(allRows, key, fieldViewConfigs[key]);
    }
    return result;
  }, [allRows, displayTypes, fieldViewConfigs, naturalFieldOrder, row]);

  function beginPanelResize(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = panelWidth;
    document.body.classList.add("is-resizing-detail-panel");

    function onPointerMove(moveEvent: PointerEvent) {
      onPanelWidthChange(startWidth - (moveEvent.clientX - startX));
    }

    function finish() {
      document.body.classList.remove("is-resizing-detail-panel");
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    }

    function onPointerUp(upEvent: PointerEvent) {
      onPanelWidthCommit(startWidth - (upEvent.clientX - startX));
      finish();
    }

    function onPointerCancel() {
      finish();
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
  }

  if (!row) {
    return (
      <>
        <DocumentPanel
          snapshot={documentPanel}
          style={primaryPanelStyle}
          ref={documentPanelRef}
          onClose={onCloseDocumentPanel}
          onWidthChange={onDocumentPanelWidthChange}
          onWidthCommit={onDocumentPanelWidthCommit}
        />
        <aside className={`detail-panel primary empty ${open ? "open" : ""}`} ref={panelRef} style={primaryPanelStyle}>
          <div className="detail-panel-resize-handle" onPointerDown={beginPanelResize} aria-label="调整详情面板宽度" role="separator" />
          <div className="panel-kicker">Record detail</div>
          <div className="panel-title">No record selected</div>
        </aside>
        <aside className="detail-panel secondary" ref={nestedPanelRef} style={primaryPanelStyle} />
      </>
    );
  }

  function openNestedField(
    fieldName: string,
    value: unknown,
    path: Array<string | number> = [],
    customTitle?: string,
    schemaContextValue?: Record<string, unknown> | null,
  ) {
    const itemCount = Array.isArray(value) ? value.length : Object.keys(value ?? {}).length;
    const tail = path.at(-1);
    let label = path.length === 0 ? fieldViewConfigs[fieldName]?.presentation?.label : undefined;
    if (typeof tail === "string" && schemaContextValue) {
      const parent = resolveNodeSchema({ sourcePath, collectionPath, rootField: fieldName, nestedPath: path.slice(0, -1), value: schemaContextValue });
      if (parent.kind === "supported") label = parent.schema.fields.find(field => field.fieldName === tail)?.presentation?.label;
    }
    setNestedStack((current) => [...current, {
      rootField: fieldName,
      path,
      title: label ? `${label} - ${itemCount} ${Array.isArray(value) ? "条" : "字段"}` : customTitle ?? `${fieldName} - ${itemCount} 条`,
      selectedIndex: null,
      schemaContextValue: schemaContextValue ?? null,
    }]);
  }

  function closeNestedPanel() {
    setNestedStack((current) => current.slice(0, -1));
  }

  function updateRootField(fieldName: string, nextValue: unknown) {
    if (canEditNestedField(nestedPermissionRef.current, currentRow, fieldName)) onEditField(fieldName, nextValue);
  }

  function updateNestedValue(rootField: string, path: Array<string | number>, nextValue: unknown) {
    if (!canEditNestedField(nestedPermissionRef.current, currentRow, rootField)) return;
    const rootValue = currentRow[rootField];
    updateRootField(rootField, updateValueAtPath(rootValue, path, nextValue));
  }

  function handlePropertyHandlePointerDown(fieldName: string, event: ReactMouseEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const source = propertyItemRefs.current[fieldName];
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    const startOrder = orderDetailFields(naturalFieldOrder, detailOrder);
    const startIndex = startOrder.indexOf(fieldName);
    if (startIndex < 0) return;
    const restOrder = startOrder.filter((field) => field !== fieldName);
    const startY = event.clientY;
    const startRect = source.getBoundingClientRect();
    let dragging = false;
    let currentTargetIndex = restOrder.findIndex((field) => startOrder.indexOf(field) >= startIndex);
    if (currentTargetIndex < 0) currentTargetIndex = restOrder.length;

    setPressedField(fieldName);

    function finish(nextOrder: string[] | null) {
      setPressedField(null);
      setDragState(null);
      document.body.classList.remove("is-dragging-detail-property");
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onPointerUp);
      if (nextOrder && nextOrder.join("\u0000") !== startOrder.join("\u0000")) {
        onReorderFields(nextOrder);
      }
    }

    function onMouseMove(moveEvent: MouseEvent) {
      const deltaY = moveEvent.clientY - startY;
      if (!dragging && Math.abs(deltaY) < 6) return;
      if (!dragging) {
        dragging = true;
        document.body.classList.add("is-dragging-detail-property");
      }
      currentTargetIndex = findDetailDropIndex(restOrder, moveEvent.clientY, propertyItemRefs.current);
      setDragState({
        field: fieldName,
        startOrder,
        targetIndex: currentTargetIndex,
        restOrder,
        ghostTop: moveEvent.clientY - (startY - startRect.top),
        ghostLeft: startRect.left,
        ghostWidth: startRect.width,
        ghostHeight: startRect.height,
      });
    }

    function onPointerUp() {
      finish(dragging ? insertDraggedField(startOrder, fieldName, currentTargetIndex) : null);
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onPointerUp);
  }

  return (
    <>
      <DocumentPanel
        snapshot={documentPanel}
        style={primaryPanelStyle}
        ref={documentPanelRef}
        onClose={onCloseDocumentPanel}
        onWidthChange={onDocumentPanelWidthChange}
        onWidthCommit={onDocumentPanelWidthCommit}
      />
      <aside className={primaryClassName} ref={panelRef} style={primaryPanelStyle}>
        <div className="detail-panel-resize-handle" onPointerDown={beginPanelResize} aria-label="调整详情面板宽度" role="separator" />
        <div className="detail-header">
          <div className="detail-title-block">
            <div className="panel-kicker">Record detail</div>
            <div className="panel-title">{String(title)}</div>
            <div className="panel-subtitle">
              {visibleRowPosition == null ? "Row hidden by current view" : `Row ${visibleRowPosition + 1} of ${rowCount}`}
            </div>
            {entryActionStatus ? (
              <div className={`detail-entry-action-status detail-entry-action-status--${entryActionStatus.tone}`}>
                <div className="detail-entry-action-status-header">
                  <strong>{entryActionStatus.title}</strong>
                  {entryActionStatus.tone !== "running" ? (
                    <button className="detail-entry-action-clear" type="button" onClick={() => onClearEntryActionStatus(entryActionStatus)}>
                      清理
                    </button>
                  ) : null}
                </div>
                {entryActionStatus.detail ? <span>{entryActionStatus.detail}</span> : null}
                {entryActionElapsed ? <span>{entryActionElapsed}</span> : null}
                {entryActionStatus.output ? (
                  <details className="detail-entry-action-output">
                    <summary>查看执行输出</summary>
                    <pre>{entryActionStatus.output}</pre>
                  </details>
                ) : null}
              </div>
            ) : entryActionErrorMessage ? <div className="panel-subtitle">{entryActionErrorMessage}</div> : null}
          </div>
          <div className="detail-nav">
            {entryActions.map((action) => {
              const EntryActionIcon = resolveDetailActionIcon(action.icon);
              return (
                <button
                  key={action.id}
                  className={`icon-button ${entryActionRunningId === action.id ? "active" : ""}`}
                  disabled={entryActionsBusy}
                  onClick={() => onRunEntryAction(action.id)}
                  title={action.label}
                  aria-label={action.label}
                >
                  <EntryActionIcon size={16} />
                </button>
              );
            })}
            {Object.keys(documentPanel.fields).length ? (
              <button
                className={`icon-button ${documentPanel.open ? "active" : ""}`}
                onClick={() => onToggleDocumentPanel(documentPanel.activeFieldName ?? undefined)}
                title="Toggle document"
              >
                <icons.jsonFile size={16} />
              </button>
            ) : null}
            <button
              className="icon-button"
              disabled={!canGoPrevious}
              onClick={() => previousRowTarget && onSelectRow(previousRowTarget.rowId, previousRowTarget.sourceRowIndex)}
              title="Previous record"
            >
              <icons.previous size={16} />
            </button>
            <button
              className="icon-button"
              disabled={!canGoNext}
              onClick={() => nextRowTarget && onSelectRow(nextRowTarget.rowId, nextRowTarget.sourceRowIndex)}
              title="Next record"
            >
              <icons.next size={16} />
            </button>
            <button className="icon-button" onClick={onClose} title="Close detail">
              <icons.close size={16} />
            </button>
          </div>
        </div>
        <div className="property-list">
          {orderedFields.map((key, index) => {
            const value = row[key];
            const issue = resolveValidationIssue(validation, rowId, sourceRowIndex, key);
            const isDragged = dragState?.field === key;
            const visibleIndex = dragState ? dragState.restOrder.indexOf(key) : index;
            return (
              <Fragment key={`${rowId ?? sourceRowIndex ?? "detail"}:${key}`}>
                {!isDragged && dragState && dragState.targetIndex === visibleIndex ? (
                  <div className="detail-drop-indicator" />
                ) : null}
                <div
                  className={`detail-property-item ${pressedField === key ? "is-pressed" : ""} ${isDragged ? "is-dragging" : ""}`}
                  ref={(element) => { propertyItemRefs.current[key] = element; }}
                >
                  <button
                    className="detail-property-handle"
                    type="button"
                    title={`Reorder ${key}`}
                    aria-label={`Reorder ${key}`}
                    onMouseDown={(event) => handlePropertyHandlePointerDown(key, event)}
                  >
                    <icons.dragHandle size={16} />
                  </button>
                  {isDragged ? (
                    <div
                      className="detail-property-placeholder"
                      style={{ minHeight: dragState?.ghostHeight ?? 72 }}
                    />
                  ) : (
                    <section className="property-block" onClick={forwardOptionFieldSurfaceClick}>
                      <PropertyHeading fieldName={key} fieldType={displayTypes[key] ?? defaultTypeFor(value)} issue={issue} presentation={inlineTemplates.some(item=>item.field===key)?{...fieldViewConfigs[key]?.presentation,label:inlineTemplates.find(item=>item.field===key)!.label}:fieldViewConfigs[key]?.presentation} />
                      {(writePolicies === null || protectedFields.has(key)) && value && typeof value === "object" ? renderNestedValueEntry({fieldName:key,value,onOpenNested:(nestedValue,path,title)=>openNestedField(key,nestedValue,path,title)}) : (writePolicies === null || protectedFields.has(key)) ? <details><summary>{writePolicies === null ? "字段权限未就绪（只读）" : "生成产物（只读）"}</summary><pre className="json-editor">{String(value ?? "")}</pre></details> : value && typeof value === "object" && !Array.isArray(value) && inlineTemplates.some(item=>item.field===key) ? <InlineTemplateField definition={inlineTemplates.find(item=>item.field===key)} projectId={projectId} sourcePath={sourcePath} collectionPath={collectionPath} rowId={rowId} field={key} value={value as Record<string,unknown>} register={onRegisterActiveTextEditor} onChange={next => updateRootField(key, next)} fallback={<button className="nested-entry-button" onClick={() => openNestedField(key, value as Record<string,unknown>, [], key)}>{key} - {Object.keys(value).length} 字段</button>} /> : generatedFieldState(row, key) ? (generatedFieldState(row, key)?.ready && typeof value === "boolean" ? <input className="generated-checkbox" type="checkbox" readOnly tabIndex={-1} checked={value} aria-readonly="true" aria-label="只读生成值" onClick={(event) => { event.preventDefault(); event.stopPropagation(); }} /> : <span className="generated-checkbox-unknown" title={generatedFieldState(row, key)?.reason}>?</span>) : renderValueEditor({
                        cellId: `detail:${rowId ?? sourceRowIndex ?? "detail"}:${key}`,
                        pathParts: [key],
                        fieldName: key,
                        primaryKeyField,
                        displayType: displayTypes[key] ?? defaultTypeFor(value),
                        presentation: fieldViewConfigs[key]?.presentation,
                        value,
                        multiSelectOptions: multiSelectOptionsByField[key]?.options ?? [],
                        selectOptions: selectOptionsByField[key] ?? [],
                        relationOptions,
                        relationConfigs,
                        sourcePath,
                        collectionPath,
                        onOpenRelationTarget,
                        onCommitMultiSelectDraft: onCommitMultiSelectDraft ? (fieldName, patch) => { if (nestedEditable(fieldName)) onCommitMultiSelectDraft(fieldName, patch); } : undefined,
                        onCommitSelectDraft: onCommitSelectDraft ? (fieldName, patch) => { if (nestedEditable(fieldName)) onCommitSelectDraft(fieldName, patch); } : undefined,
                        onEditField: updateRootField,
                        onRegisterActiveTextEditor,
                        documentFieldLabel: documentPanel.fields[key] ?? null,
                        documentFieldActive: documentPanel.fieldName === key && documentPanel.open,
                        onToggleDocument: onToggleDocumentPanel,
                        onOpenNested: (nestedValue, path, customTitle) => openNestedField(key, nestedValue, path, customTitle),
                      })}
                    </section>
                  )}
                </div>
              </Fragment>
            );
          })}
          {dragState && dragState.targetIndex === dragState.restOrder.length ? (
            <div className="detail-drop-indicator" />
          ) : null}
        </div>
        <RelationBacklinksPanel
          backlinks={relationBacklinks}
          impacts={primaryKeyImpacts}
          syncPlan={primaryKeySyncPlan}
          syncResult={primaryKeySyncResult}
          syncing={commandSaving}
          onOpenBacklink={onOpenBacklink}
          onRequestSyncSave={onRequestSyncSave}
        />
      </aside>
      <aside
        className={`detail-panel secondary ${activeNested ? "open" : ""} ${tertiaryPanelOpen ? "with-tertiary" : ""}`}
        ref={nestedPanelRef}
        style={primaryPanelStyle}
      >
        {activeArrayNested && activeArrayValue ? (
          <NestedCollectionPanel
            editable={nestedEditable(activeArrayNested.rootField)}
            resolveNodeSchema={resolveNodeSchema}
            relationOptions={relationOptions}
            relationConfigs={relationConfigs}
            sourcePath={sourcePath}
            collectionPath={collectionPath}
            title={activeArrayNested.title}
            items={activeArrayValue}
            rootField={activeArrayNested.rootField}
            basePath={activeArrayNested.path}
            selectedIndex={activeArrayNested.selectedIndex}
            onBack={() => {
              setNestedStack((current) => current.slice(0, activeArrayNestedIndex));
            }}
            onCloseAll={() => setNestedStack([])}
            onSelectItem={(selectedIndex) => {
              setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex } : entry));
            }}
            onAddItem={() => {
              if (!nestedEditable(activeArrayNested.rootField)) return;
              const schemaDefault = resolveNodeSchema({
                sourcePath,
                collectionPath,
                rootField: activeArrayNested.rootField,
                nestedPath: [...activeArrayNested.path, activeArrayValue.length],
                value: {},
                contextValue: null,
              });
              const nextItem = schemaDefault.kind === "supported"
                ? cloneNestedValue(schemaDefault.schema.defaultValue)
                : makeEmptyNestedItem(activeArrayValue[0]);
              updateNestedValue(activeArrayNested.rootField, activeArrayNested.path, [...activeArrayValue, nextItem]);
              setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex: activeArrayValue.length } : entry));
            }}
            onDuplicateItem={(selectedIndex) => {
              if (!nestedEditable(activeArrayNested.rootField)) return;
              const nextItems = [...activeArrayValue];
              nextItems.splice(selectedIndex + 1, 0, cloneNestedValue(activeArrayValue[selectedIndex]));
              updateNestedValue(activeArrayNested.rootField, activeArrayNested.path, nextItems);
              setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex: selectedIndex + 1 } : entry));
            }}
            onMoveItem={(selectedIndex, direction) => {
              if (!nestedEditable(activeArrayNested.rootField)) return;
              const targetIndex = direction === "up" ? selectedIndex - 1 : selectedIndex + 1;
              if (targetIndex < 0 || targetIndex >= activeArrayValue.length) return;
              updateNestedValue(activeArrayNested.rootField, activeArrayNested.path, moveArrayItem(activeArrayValue, selectedIndex, targetIndex));
              setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex: targetIndex } : entry));
            }}
            onDeleteItem={(selectedIndex) => {
              if (!nestedEditable(activeArrayNested.rootField)) return;
              updateNestedValue(activeArrayNested.rootField, activeArrayNested.path, activeArrayValue.filter((_, index) => index !== selectedIndex));
              setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? {
                ...entry,
                selectedIndex: activeArrayValue.length <= 1 ? null : Math.max(0, selectedIndex - 1),
              } : entry));
            }}
            onEditItem={(selectedIndex, nextValue) => updateNestedValue(activeArrayNested.rootField, [...activeArrayNested.path, selectedIndex], nextValue)}
            onOpenNested={(selectedIndex, pathSuffix, nestedValue, schemaContextValue) => {
              const tail = pathSuffix.at(-1);
              const segmentLabel = typeof tail === "string" && tail ? tail : `item ${selectedIndex + 1}`;
              openNestedField(
                activeArrayNested.rootField,
                nestedValue,
                [...activeArrayNested.path, selectedIndex, ...pathSuffix],
                `${segmentLabel} - ${Array.isArray(nestedValue) ? nestedValue.length : 0} 条`,
                schemaContextValue,
              );
            }}
          />
        ) : activeNested && isPlainObjectValue(activeNestedValue) ? (
          <NodeEditorHost
            nestedSchemaResolver={nestedSchemaResolver}
            dataSourceId={dataSourceId}
            dataSourcePath={dataSourcePath}
            title={activeNested.title}
            value={activeNestedValue}
            rootField={activeNested.rootField}
            editable={nestedEditable(activeNested.rootField)}
            basePath={activeNested.path}
            relationOptions={relationOptions}
            relationConfigs={relationConfigs}
            sourcePath={sourcePath}
            collectionPath={collectionPath}
            schemaContextValue={nestedParent(activeNested)}
            onBack={closeNestedPanel}
            onCloseAll={() => setNestedStack([])}
            onEditValue={(path, nextValue) => updateNestedValue(activeNested.rootField, [...activeNested.path, ...path], nextValue)}
            onOpenNested={(pathSuffix, nestedValue, schemaContextValue) => {
              const tail = pathSuffix.at(-1);
              const segmentLabel = typeof tail === "string" && tail ? tail : activeNested.rootField;
              openNestedField(
                activeNested.rootField,
                nestedValue,
                [...activeNested.path, ...pathSuffix],
                `${segmentLabel} - ${Array.isArray(nestedValue) ? nestedValue.length : Object.keys(nestedValue ?? {}).length} 条`,
                schemaContextValue,
              );
            }}
          />
        ) : null}
      </aside>
      <aside
        className={`detail-panel tertiary ${tertiaryPanelOpen ? "open" : ""}`}
        ref={tertiaryPanelRef}
        style={primaryPanelStyle}
      >
        {tertiaryNested && Array.isArray(activeNestedValue) ? (
          <NestedCollectionPanel
            editable={nestedEditable(tertiaryNested.rootField)}
            resolveNodeSchema={resolveNodeSchema}
            relationOptions={relationOptions}
            relationConfigs={relationConfigs}
            sourcePath={sourcePath}
            collectionPath={collectionPath}
            title={tertiaryNested.title}
            items={activeNestedValue}
            rootField={tertiaryNested.rootField}
            basePath={tertiaryNested.path}
            selectedIndex={tertiaryNested.selectedIndex}
            onBack={closeNestedPanel}
            onCloseAll={() => setNestedStack([])}
            onSelectItem={(selectedIndex) => {
              setNestedStack((current) => current.map((entry, index) => index === current.length - 1 ? { ...entry, selectedIndex } : entry));
            }}
            onAddItem={() => {
              if (!nestedEditable(tertiaryNested.rootField)) return;
              const schemaDefault = resolveNodeSchema({
                sourcePath,
                collectionPath,
                rootField: tertiaryNested.rootField,
                nestedPath: [...tertiaryNested.path, activeNestedValue.length],
                value: {},
                contextValue: null,
              });
              const nextItem = schemaDefault.kind === "supported"
                ? cloneNestedValue(schemaDefault.schema.defaultValue)
                : makeEmptyNestedItem(activeNestedValue[0]);
              updateNestedValue(tertiaryNested.rootField, tertiaryNested.path, [...activeNestedValue, nextItem]);
              setNestedStack((current) => current.map((entry, index) => index === current.length - 1 ? { ...entry, selectedIndex: activeNestedValue.length } : entry));
            }}
            onDuplicateItem={(selectedIndex) => {
              if (!nestedEditable(tertiaryNested.rootField)) return;
              const nextItems = [...activeNestedValue];
              nextItems.splice(selectedIndex + 1, 0, cloneNestedValue(activeNestedValue[selectedIndex]));
              updateNestedValue(tertiaryNested.rootField, tertiaryNested.path, nextItems);
              setNestedStack((current) => current.map((entry, index) => index === current.length - 1 ? { ...entry, selectedIndex: selectedIndex + 1 } : entry));
            }}
            onMoveItem={(selectedIndex, direction) => {
              if (!nestedEditable(tertiaryNested.rootField)) return;
              const targetIndex = direction === "up" ? selectedIndex - 1 : selectedIndex + 1;
              if (targetIndex < 0 || targetIndex >= activeNestedValue.length) return;
              updateNestedValue(tertiaryNested.rootField, tertiaryNested.path, moveArrayItem(activeNestedValue, selectedIndex, targetIndex));
              setNestedStack((current) => current.map((entry, index) => index === current.length - 1 ? { ...entry, selectedIndex: targetIndex } : entry));
            }}
            onDeleteItem={(selectedIndex) => {
              if (!nestedEditable(tertiaryNested.rootField)) return;
              updateNestedValue(tertiaryNested.rootField, tertiaryNested.path, activeNestedValue.filter((_, index) => index !== selectedIndex));
              setNestedStack((current) => current.map((entry, index) => index === current.length - 1 ? {
                ...entry,
                selectedIndex: activeNestedValue.length <= 1 ? null : Math.max(0, selectedIndex - 1),
              } : entry));
            }}
            onEditItem={(selectedIndex, nextValue) => updateNestedValue(tertiaryNested.rootField, [...tertiaryNested.path, selectedIndex], nextValue)}
            onOpenNested={(selectedIndex, pathSuffix, nestedValue, schemaContextValue) => {
              const tail = pathSuffix.at(-1);
              const segmentLabel = typeof tail === "string" && tail ? tail : `item ${selectedIndex + 1}`;
              openNestedField(
                tertiaryNested.rootField,
                nestedValue,
                [...tertiaryNested.path, selectedIndex, ...pathSuffix],
                `${segmentLabel} - ${Array.isArray(nestedValue) ? nestedValue.length : 0} 条`,
                schemaContextValue,
              );
            }}
          />
        ) : tertiaryNested && isPlainObjectValue(activeNestedValue) ? (
          <NodeEditorHost
            nestedSchemaResolver={nestedSchemaResolver}
            dataSourceId={dataSourceId}
            dataSourcePath={dataSourcePath}
            title={tertiaryNested.title}
            value={activeNestedValue}
            rootField={tertiaryNested.rootField}
            editable={nestedEditable(tertiaryNested.rootField)}
            basePath={tertiaryNested.path}
            relationOptions={relationOptions}
            relationConfigs={relationConfigs}
            sourcePath={sourcePath}
            collectionPath={collectionPath}
            schemaContextValue={nestedParent(tertiaryNested)}
            onBack={closeNestedPanel}
            onCloseAll={() => setNestedStack([])}
            onEditValue={(path, nextValue) => updateNestedValue(tertiaryNested.rootField, [...tertiaryNested.path, ...path], nextValue)}
            onOpenNested={(pathSuffix, nestedValue, schemaContextValue) => {
              const tail = pathSuffix.at(-1);
              const segmentLabel = typeof tail === "string" && tail ? tail : tertiaryNested.rootField;
              openNestedField(
                tertiaryNested.rootField,
                nestedValue,
                [...tertiaryNested.path, ...pathSuffix],
                `${segmentLabel} - ${Array.isArray(nestedValue) ? nestedValue.length : Object.keys(nestedValue ?? {}).length} 条`,
                schemaContextValue,
              );
            }}
          />
        ) : activeArrayNested && activeArrayNested.selectedIndex != null ? (
          activeArraySelectedItemSchema?.kind === "supported" && isPlainObjectValue(activeArraySelectedItem) ? (
            <NodeEditorHost
              nestedSchemaResolver={nestedSchemaResolver}
              dataSourceId={dataSourceId}
              dataSourcePath={dataSourcePath}
              title={String(buildNestedItemCard(activeArraySelectedItem, activeArrayNested.selectedIndex, activeArraySelectedItemSchema).title)}
              value={activeArraySelectedItem}
              rootField={activeArrayNested.rootField}
            editable={nestedEditable(activeArrayNested.rootField)}
              basePath={[...activeArrayNested.path, activeArrayNested.selectedIndex]}
              relationOptions={relationOptions}
              relationConfigs={relationConfigs}
              sourcePath={sourcePath}
              collectionPath={collectionPath}
              onBack={() => {
                setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex: null } : entry));
              }}
              onCloseAll={() => setNestedStack([])}
              onEditValue={(path, nextValue) => updateNestedValue(activeArrayNested.rootField, [...activeArrayNested.path, activeArrayNested.selectedIndex!, ...path], nextValue)}
              onOpenNested={(pathSuffix, nestedValue, schemaContextValue) => {
                const tail = pathSuffix.at(-1);
                const segmentLabel = typeof tail === "string" && tail ? tail : `item ${activeArrayNested.selectedIndex! + 1}`;
                openNestedField(
                  activeArrayNested.rootField,
                  nestedValue,
                  [...activeArrayNested.path, activeArrayNested.selectedIndex!, ...pathSuffix],
                  `${segmentLabel} - ${Array.isArray(nestedValue) ? nestedValue.length : Object.keys(nestedValue ?? {}).length} 条`,
                  schemaContextValue,
                );
              }}
            />
          ) : (
            <>
              <div className="detail-header">
                <div className="detail-title-block">
                  <div className="panel-kicker">Nested detail</div>
                  <div className="panel-title">{`${activeArrayNested.rootField}[${activeArrayNested.selectedIndex + 1}]`}</div>
                  <div className="panel-subtitle">Schema fallback</div>
                </div>
                <div className="detail-nav">
                  <button
                    className="icon-button"
                    onClick={() => {
                      setNestedStack((current) => current.map((entry, index) => index === activeArrayNestedIndex ? { ...entry, selectedIndex: null } : entry));
                    }}
                    title="Back"
                  >
                    <icons.previous size={16} />
                  </button>
                  <button className="icon-button" onClick={() => setNestedStack([])} title="Close nested detail">
                    <icons.close size={16} />
                  </button>
                </div>
              </div>
              {renderUnsupportedNestedItem(
                activeArraySelectedItem,
                activeArrayNested.rootField,
                activeArrayNested.selectedIndex,
                (index, nextValue) => updateNestedValue(activeArrayNested.rootField, [...activeArrayNested.path, index], nextValue),
                nestedEditable(activeArrayNested.rootField),
              )}
            </>
          )
        ) : null}
      </aside>
      {dragState ? (
        <div
          className="detail-property-ghost"
          style={{
            top: dragState.ghostTop,
            left: dragState.ghostLeft,
            width: dragState.ghostWidth,
            minHeight: dragState.ghostHeight,
          }}
        >
          <span className="detail-property-ghost-label">{dragState.field}</span>
        </div>
      ) : null}
    </>
  );
}

function resolveDetailActionIcon(iconId: string) {
  const sharedViewIcon = readSharedViewIconComponent(iconId);
  if (typeof sharedViewIcon === "function") return sharedViewIcon;
  const candidate = icons[iconId as keyof typeof icons];
  return typeof candidate === "function" ? candidate : sharedViewFallbackIcon;
}

function NestedCollectionPanel(props: {
  title: string;
  items: unknown[];
  editable: boolean;
  resolveNodeSchema: (context: ResolveNestedNodeSchemaContext) => ResolveNestedNodeSchemaResult;
  rootField: string;
  basePath: Array<string | number>;
  relationOptions: Record<string, RelationOption[]>;
  relationConfigs?: Record<string, RelationConfig>;
  sourcePath?: string | null;
  collectionPath?: string;
  selectedIndex: number | null;
  onBack: () => void;
  onCloseAll: () => void;
  onSelectItem: (index: number) => void;
  onAddItem: () => void;
  onDuplicateItem: (index: number) => void;
  onMoveItem: (index: number, direction: "up" | "down") => void;
  onDeleteItem: (index: number) => void;
  onEditItem: (index: number, value: unknown) => void;
  onOpenNested: (
    selectedIndex: number,
    pathSuffix: Array<string | number>,
    nestedValue: unknown,
    schemaContextValue?: Record<string, unknown> | null,
  ) => void;
}) {
  const itemCards = props.items.map((item, index) => {
    const resolved = isPlainObjectValue(item)
      ? props.resolveNodeSchema({
        sourcePath: props.sourcePath,
        collectionPath: props.collectionPath,
        rootField: props.rootField,
        nestedPath: [...props.basePath, index],
        value: item,
        contextValue: null,
      })
      : null;
    return buildNestedItemCard(item, index, resolved);
  });

  return (
    <>
      <div className="detail-header">
        <div className="detail-title-block">
          <div className="panel-kicker">Nested detail</div>
          <div className="panel-title">{props.title}</div>
          <div className="panel-subtitle">{props.items.length} items</div>
        </div>
        <div className="detail-nav">
          <button className="icon-button" onClick={props.onBack} title="Back">
            <icons.previous size={16} />
          </button>
          <button className="icon-button" onClick={props.onCloseAll} title="Close nested detail">
            <icons.close size={16} />
          </button>
        </div>
      </div>
      <section className="nested-collection-rail">
        <div className="nested-panel-toolbar">
          <button className="ghost-button ghost-button--primary nested-toolbar-button" disabled={!props.editable} onClick={props.onAddItem} type="button">
            <icons.addField size={15} />
            <span>增加项目</span>
          </button>
          {props.selectedIndex != null ? (
            <div className="nested-panel-toolbar-group" aria-label="Selected item actions">
              <button
                className="ghost-button nested-toolbar-button nested-toolbar-button--icon"
                onClick={() => props.onDuplicateItem(props.selectedIndex!)}
                disabled={!props.editable}
                title="Duplicate item"
                aria-label="Duplicate item"
                type="button"
              >
                <icons.copy size={15} />
              </button>
              <button
                className="ghost-button nested-toolbar-button nested-toolbar-button--icon"
                onClick={() => props.onMoveItem(props.selectedIndex!, "up")}
                disabled={!props.editable || props.selectedIndex <= 0}
                title="Move item up"
                aria-label="Move item up"
                type="button"
              >
                <icons.up size={15} />
              </button>
              <button
                className="ghost-button nested-toolbar-button nested-toolbar-button--icon"
                onClick={() => props.onMoveItem(props.selectedIndex!, "down")}
                disabled={!props.editable || props.selectedIndex >= props.items.length - 1}
                title="Move item down"
                aria-label="Move item down"
                type="button"
              >
                <icons.down size={15} />
              </button>
              <button
                className="ghost-button ghost-button--danger nested-toolbar-button nested-toolbar-button--icon"
                onClick={() => props.onDeleteItem(props.selectedIndex!)}
                disabled={!props.editable}
                title="Delete item"
                aria-label="Delete item"
                type="button"
              >
                <icons.delete size={15} />
              </button>
            </div>
          ) : null}
        </div>
        <div className="nested-item-list">
        {itemCards.map((card, index) => (
          <button
            className={`nested-item-button ${props.selectedIndex === index ? "selected" : ""}`}
            key={index}
            onClick={() => props.onSelectItem(index)}
            type="button"
          >
            <span className="nested-item-button-meta">{card.meta}</span>
            <strong>{card.title}</strong>
            <span className="nested-item-button-summary">{card.summary}</span>
            <span className="nested-item-button-status">{card.status}</span>
          </button>
        ))}
        </div>
      </section>
    </>
  );
}

function renderUnsupportedNestedItem(
  item: unknown,
  rootField: string,
  index: number,
  onEditItem: (index: number, value: unknown) => void,
  editable: boolean,
) {
  if (Array.isArray(item) || isPlainObjectValue(item)) {
    const handleCopyJson = async () => {
      if (typeof navigator === "undefined" || !navigator.clipboard) return;
      await navigator.clipboard.writeText(JSON.stringify(item, null, 2));
    };

    return (
      <section className="property-block property-block--fallback" onClick={forwardOptionFieldSurfaceClick}>
        <div className="fallback-state-kicker">Read-only fallback</div>
        <div className="fallback-state-title">当前结构暂未进入节点编辑器</div>
        <div className="fallback-state-description">Unsupported nested structure.</div>
        <div className="fallback-state-subtitle">{`${rootField}[${index}]`}</div>
        <div className="json-actions">
          <button className="ghost-button nested-toolbar-button" onClick={() => void handleCopyJson()} type="button">
            <icons.copy size={15} />
            <span>复制 JSON</span>
          </button>
        </div>
        <pre className="json-editor">{JSON.stringify(item, null, 2)}</pre>
      </section>
    );
  }

  return (
    <section className="property-block" onClick={forwardOptionFieldSurfaceClick}>
      <PropertyHeading fieldName="value" fieldType={defaultTypeFor(item)} />
      <input
        className="detail-input"
        value={item == null ? "" : String(item)}
        readOnly={!editable}
        onChange={(event) => { if (editable) onEditItem(index, event.target.value); }}
      />
    </section>
  );
}

function PropertyHeading({ fieldName, fieldType, issue, presentation }: { fieldName: string; fieldType: FieldDisplayType; issue?: ValidationIssue | null; presentation?: FieldViewConfig["presentation"] }) {
  return (
    <div className="property-heading">
      <span className="property-heading-label">
        <span className="property-heading-icon" data-field-type-icon={fieldType}>
          <FieldTypeIcon fieldType={fieldType} size={14} strokeWidth={2.2} />
        </span>
        <span title={presentation?.description}>{presentation?.label ?? fieldName}</span>
      </span>
      {issue ? <small className={issue.severity}>{issue.message}</small> : null}
    </div>
  );
}

function renderNestedValueEntry(props: {fieldName:string;presentation?:FieldViewConfig["presentation"];value:unknown;onOpenNested:(value:unknown,path:Array<string|number>,title?:string)=>void}) {
  if (Array.isArray(props.value)) {
    return (
      <button className="nested-entry-button" onClick={() => props.onOpenNested(props.value as unknown[], [])}>
        <icons.nested size={15} />
        <span>{props.presentation?.label ?? props.fieldName} - {summarizeArrayValue(props.value)}</span>
      </button>
    );
  }
  if (props.value && typeof props.value === "object") {
    return (
      <button className="nested-entry-button" onClick={() => props.onOpenNested(props.value as Record<string, unknown>, [], `${props.fieldName} - ${Object.keys(props.value as Record<string, unknown>).length} 字段`)}>
        <icons.nested size={15} />
        <span>{props.presentation?.label ?? props.fieldName} - {summarizeObjectValue(props.value as Record<string, unknown>)}</span>
      </button>
    );
  }
  return null;
}

function renderValueEditor(props: {
  cellId: string;
  pathParts: Array<string | number>;
  fieldName: string;
  primaryKeyField: string | null;
  displayType: FieldDisplayType;
  presentation?: FieldViewConfig["presentation"];
  value: unknown;
  multiSelectOptions: MultiSelectOptionView[];
  selectOptions: MultiSelectOptionView[];
  relationOptions: Record<string, RelationOption[]>;
  relationConfigs?: Record<string, RelationConfig>;
  sourcePath?: string | null;
  collectionPath?: string;
  onOpenRelationTarget?: (config: RelationConfig, value: string | number) => void;
  onCommitMultiSelectDraft?: (fieldName: string, patch: OptionFieldDraftCommit) => void;
  onCommitSelectDraft?: (fieldName: string, patch: OptionFieldDraftCommit) => void;
  onEditField: (fieldName: string, value: unknown) => void;
  onRegisterActiveTextEditor?: ActiveTextEditorRegistrar;
  documentFieldLabel?: string | null;
  documentFieldActive?: boolean;
  onToggleDocument?: (fieldName?: string) => void;
  onOpenNested: (value: unknown, path: Array<string | number>, customTitle?: string) => void;
}) {
  const relation = getRelationConfig(props.pathParts, props.relationOptions, props.relationConfigs, props.sourcePath, props.collectionPath);
  if (relation && isRelationValue(props.value)) {
    return (
      <RelationCellEditor
        cellId={props.cellId}
        configured={relation.configured}
        ready={relation.ready}
        mode={relation.mode}
        options={relation.options}
        surface="detail"
        value={props.value as string | number | null | Array<string | number>}
        onOpenTarget={relation.config && props.onOpenRelationTarget ? (value) => props.onOpenRelationTarget!(relation.config!, value) : undefined}
        onEdit={(next) => props.onEditField(props.fieldName, next)}
      />
    );
  }
  if (props.displayType === "Checkbox") {
    return (
      <label className="checkbox-cell" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          checked={Boolean(props.value)}
          style={checkboxCheckedStyle(Boolean(props.value), props.presentation)}
          onChange={(event) => props.onEditField(props.fieldName, event.target.checked)}
        />
      </label>
    );
  }
  if (props.displayType === "Document") {
    const triggerLabel = props.documentFieldLabel ?? (props.value == null || props.value === "" ? "未关联文档" : String(props.value));
    return (
      <button
        className={`document-field-trigger ${props.documentFieldActive ? "active" : ""}`}
        onClick={() => props.onToggleDocument?.(props.fieldName)}
        type="button"
      >
        <icons.jsonFile size={15} />
        <span>{triggerLabel}</span>
      </button>
    );
  }
  if (props.displayType === "Select" && (props.value == null || typeof props.value === "string" || typeof props.value === "number")) {
    if (!props.onCommitSelectDraft) {
      const selectedOption = props.selectOptions.find((option) => String(option.value) === String(props.value));
      return (
        <div className="chips-cell">
          {props.value == null || props.value === ""
            ? <span className="select-placeholder">未设置</span>
            : (
              <span className="chip" style={chipStyleForValue(props.value, selectedOption?.color ?? null)}>
                {selectedOption?.label ?? String(props.value)}
              </span>
            )}
        </div>
      );
    }
    return (
      <div className="option-field-click-surface" onClick={forwardOptionFieldSurfaceClick}>
        <SelectCellEditor
          cellId={props.cellId}
          key={props.cellId}
          onCommitDraft={(patch) => props.onCommitSelectDraft!(props.fieldName, patch)}
          options={props.selectOptions}
          surface="detail"
          value={props.value as string | number | null}
        />
      </div>
    );
  }
  if (props.displayType === "Multi-select" && Array.isArray(props.value)) {
    if (!props.onCommitMultiSelectDraft) {
      return (
        <div className="chips-cell">
          {(props.value as Array<string | number>).map((item, index) => {
            const option = props.multiSelectOptions.find((candidate) => String(candidate.value) === String(item));
            return (
              <span className="chip" key={`${item}-${index}`} style={chipStyleForValue(item, option?.color ?? null)}>
                {option?.label ?? String(item)}
              </span>
            );
          })}
        </div>
      );
    }
    return (
      <div className="option-field-click-surface" onClick={forwardOptionFieldSurfaceClick}>
        <MultiSelectCellEditor
          cellId={props.cellId}
          key={props.cellId}
          onCommitDraft={(patch) => props.onCommitMultiSelectDraft!(props.fieldName, patch)}
          surface="detail"
          value={props.value as Array<string | number>}
          options={props.multiSelectOptions}
        />
      </div>
    );
  }
  if (props.value && typeof props.value === "object") return renderNestedValueEntry(props);
  if (isPersistentEntryIdField(props.fieldName)) {
    return (
      <input
        className="detail-input detail-input--readonly"
        value={props.value == null ? "" : String(props.value)}
        readOnly
      />
    );
  }
  if (shouldUseMultilineEditor(props.fieldName, props.value)) {
    return (
      <DetailStableTextEditor
        multiline
        identityKey={props.cellId}
        className="detail-input detail-textarea"
        value={props.value}
        fieldName={props.fieldName}
        onEditField={props.onEditField}
        onRegisterActiveEditor={props.onRegisterActiveTextEditor}
      />
    );
  }
  if (props.displayType === "Number" && (props.value == null || typeof props.value === "string" || typeof props.value === "number")) {
    return (
      <DetailStableTextEditor
        identityKey={props.cellId}
        className="detail-input"
        value={props.value}
        fieldName={props.fieldName}
        inputMode="decimal"
        normalizeInput={sanitizeNumberDraft}
        mapValue={(next) => parseNumberDraft(next)}
        onEditField={props.onEditField}
        onRegisterActiveEditor={props.onRegisterActiveTextEditor}
      />
    );
  }
  return (
      <DetailStableTextEditor
        identityKey={props.cellId}
        className="detail-input"
        value={props.value}
        fieldName={props.fieldName}
        onEditField={props.onEditField}
        onRegisterActiveEditor={props.onRegisterActiveTextEditor}
      />
  );
}

function DetailStableTextEditor(
  {
      multiline = false,
      identityKey,
      className,
      value,
      fieldName,
      inputMode,
      normalizeInput,
      commitMode = "realtime",
      mapValue = (next: string) => next,
      onEditField,
      onRegisterActiveEditor,
    }: {
      multiline?: boolean;
      identityKey: string;
      className: string;
      value: unknown;
      fieldName: string;
      inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
      normalizeInput?: (value: string) => string;
      commitMode?: "realtime" | "manual";
      mapValue?: (value: string) => unknown;
      onEditField: (fieldName: string, value: unknown) => void;
      onRegisterActiveEditor?: ActiveTextEditorRegistrar;
    },
) {
  const inputRef = useRef<StableTextInputHandle | null>(null);
  const activeHandleRef = useRef<ActiveTextEditorHandle | null>(null);

  function registerActiveEditor() {
    const handle: ActiveTextEditorHandle = {
      identityKey,
      flushDraft: () => inputRef.current?.flushDraft(),
    };
    activeHandleRef.current = handle;
    onRegisterActiveEditor?.(handle);
  }

  function clearActiveEditor() {
    if (!activeHandleRef.current) return;
    onRegisterActiveEditor?.(null, activeHandleRef.current);
    activeHandleRef.current = null;
  }

  useEffect(() => () => {
    if (activeHandleRef.current) onRegisterActiveEditor?.(null, activeHandleRef.current);
  }, [onRegisterActiveEditor]);

  const sharedProps = {
    identityKey,
    className,
    value,
    inputMode,
    commitMode,
    normalizeInput,
    onChangeValue: (next: string) => onEditField(fieldName, mapValue(next)),
    onFocus: registerActiveEditor,
    onBlur: clearActiveEditor,
  };

  if (multiline) return <StableTextarea {...sharedProps} ref={inputRef} />;
  return <StableTextInput {...sharedProps} ref={inputRef} />;
}

function getRelationConfig(
  pathParts: Array<string | number>,
  relationOptions: Record<string, RelationOption[]>,
  relationConfigs: Record<string, RelationConfig> = {},
  sourcePath?: string | null,
  collectionPath?: string,
) {
  if (sourcePath && collectionPath) {
    const relationKey = buildRelationKey({ sourceFile: sourcePath, sourceCollection: collectionPath, fieldPath: pathParts });
    const config = relationConfigs[relationKey];
    if (config) {
      return {
        configured: true,
        config,
        mode: config.mode,
        options: relationOptions[relationKey] ?? [],
        ready: Array.isArray(relationOptions[relationKey]),
      };
    }
  }
  return null;
}

function isRelationValue(value: unknown) {
  if (value == null) return true;
  if (typeof value === "string" || typeof value === "number") return true;
  return Array.isArray(value) && value.every((item) => item == null || typeof item === "string" || typeof item === "number");
}

function summarizeArrayValue(value: unknown[]) {
  if (value.length === 0) return "0 条";
  const kind = value.every((item) => item && typeof item === "object") ? "记录" : "项目";
  return `${value.length} ${kind}`;
}

function summarizeObjectValue(value: Record<string, unknown>) {
  const keys = Object.keys(value);
  if (keys.length === 0) return "0 字段";
  return `${keys.length} 字段`;
}

function getNestedItemSummary(item: unknown, index: number) {
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const record = item as Record<string, unknown>;
    return String(getRecordTitle(record, Object.keys(record), index));
  }
  return item == null || item === "" ? `Item ${index + 1}` : String(item);
}

function getNestedItemMeta(item: unknown) {
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const record = item as Record<string, unknown>;
    return Object.keys(record).slice(0, 3).join(" / ");
  }
  return "";
}

function makeEmptyNestedItem(sample: unknown) {
  if (Array.isArray(sample)) return [];
  if (sample && typeof sample === "object") {
    return Object.fromEntries(Object.keys(sample as Record<string, unknown>).map((key) => [key, ""]));
  }
  return "";
}

function getValueAtPath(value: unknown, path: Array<string | number>) {
  return path.reduce<unknown>((current, segment) => {
    if (Array.isArray(current) && typeof segment === "number") return current[segment];
    if (current && typeof current === "object" && typeof segment === "string") return (current as Record<string, unknown>)[segment];
    return undefined;
  }, value);
}

function updateValueAtPath(value: unknown, path: Array<string | number>, nextValue: unknown): unknown {
  if (path.length === 0) return nextValue;
  const [head, ...rest] = path;
  if (Array.isArray(value) && typeof head === "number") {
    return value.map((item, index) => index === head ? updateValueAtPath(item, rest, nextValue) : item);
  }
  if (value && typeof value === "object" && typeof head === "string") {
    return {
      ...(value as Record<string, unknown>),
      [head]: updateValueAtPath((value as Record<string, unknown>)[head], rest, nextValue),
    };
  }
  return value;
}

function orderDetailFields(fields: string[], detailOrder: string[]) {
  const known = detailOrder.filter((field) => fields.includes(field));
  const rest = fields.filter((field) => !known.includes(field));
  return [...known, ...rest];
}

function findDetailDropIndex(order: string[], pointerY: number, refs: Record<string, HTMLElement | null>) {
  let targetIndex = order.length;
  for (const fieldName of order) {
    const element = refs[fieldName];
    if (!element) continue;
    const rect = element.getBoundingClientRect();
    const midpoint = rect.top + rect.height / 2;
    const fieldIndex = order.indexOf(fieldName);
    if (pointerY < midpoint) {
      targetIndex = fieldIndex;
      break;
    }
  }
  return Math.max(0, Math.min(order.length, targetIndex));
}

function insertDraggedField(order: string[], draggedField: string, targetIndex: number) {
  const withoutDragged = order.filter((field) => field !== draggedField);
  const next = [...withoutDragged];
  next.splice(Math.max(0, Math.min(withoutDragged.length, targetIndex)), 0, draggedField);
  return next;
}

function shouldUseMultilineEditor(fieldName: string, value: unknown) {
  if (typeof value !== "string") return false;
  const normalized = fieldName.toLowerCase();
  if (value.includes("\n")) return true;
  if (value.length >= 60) return true;
  return /(description|summary|notes?|text|content|body|dialog|dialogue|lore|flavor)/.test(normalized);
}

function isPlainObjectValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isMeaningfullyFilled(value: unknown) {
  if (value == null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function buildNestedItemCard(
  item: unknown,
  index: number,
  resolved: ResolveNestedNodeSchemaResult | null,
) {
  if (resolved?.kind === "supported" && isPlainObjectValue(item)) {
    const record = item as Record<string, unknown>;
    const schemaFields = resolved.schema.fields;
    const unknownFieldCount = Object.keys(record).filter((fieldName) => !schemaFields.some((field) => field.fieldName === fieldName)).length;
    const filledFieldCount = schemaFields.reduce((count, field) => count + (isMeaningfullyFilled(record[field.fieldName]) ? 1 : 0), 0);
    const summarySegments = schemaFields
      .filter((field) => field.fieldName !== resolved.discriminatorField)
      .map((field) => {
        const value = record[field.fieldName];
        const option = field.options?.find(item => item.value === value);
        return formatNestedSummaryField(field.presentation?.label || field.fieldName, option?.label ?? value);
      })
      .filter((value): value is string => value != null)
      .slice(0, 3);
    const discriminatorValue = resolved.discriminatorField ? record[resolved.discriminatorField] : null;
    const title = discriminatorValue != null && discriminatorValue !== ""
      ? String(discriminatorValue)
      : getNestedItemSummary(item, index);
    const statusParts = [`${filledFieldCount}/${schemaFields.length} filled`];
    if (unknownFieldCount > 0) statusParts.push(`${unknownFieldCount} unknown`);
    return {
      title,
      summary: summarySegments.join(" · ") || getNestedItemMeta(item),
      status: statusParts.join(" · "),
      meta: `Item ${index + 1} · ${resolved.schema.title}`,
    };
  }

  if (Array.isArray(item) || isPlainObjectValue(item)) {
    return {
      title: getNestedItemSummary(item, index),
      summary: getNestedItemMeta(item) || "Unsupported nested structure.",
      status: "Read-only fallback",
      meta: `Item ${index + 1}`,
    };
  }

  return {
    title: getNestedItemSummary(item, index),
    summary: getNestedItemMeta(item) || "Primitive item",
    status: "Direct value",
    meta: `Item ${index + 1}`,
  };
}

function formatNestedSummaryField(fieldName: string, value: unknown) {
  if (!isMeaningfullyFilled(value)) return null;
  if (typeof value === "string" || typeof value === "number") return `${fieldName}: ${String(value)}`;
  if (Array.isArray(value)) return `${fieldName}: ${value.length}`;
  if (isPlainObjectValue(value)) return `${fieldName}: ${Object.keys(value).length} fields`;
  if (typeof value === "boolean") return `${fieldName}: ${value ? "yes" : "no"}`;
  return `${fieldName}: ${String(value)}`;
}

function cloneNestedValue<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneNestedValue(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneNestedValue(item)])) as T;
  }
  return value;
}

function moveArrayItem<T>(items: T[], fromIndex: number, toIndex: number) {
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
