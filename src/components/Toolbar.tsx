import { useEffect, useRef, useState, type RefObject } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Select from "@radix-ui/react-select";
import type { UiPreferences, UiTheme } from "../ui-preferences";
import type { AutosaveState } from "../save-coordinator";
import { icons } from "./icons";
import { ExpandableSearch } from "./ExpandableSearch";

type ToolbarProps = {
  dependencyLoadState: Record<string, string>;
  onRetryDependencies: () => void;
  snapshot: ToolbarSnapshot;
  onQueryChange: (value: string) => void;
  onSaveSharedViewPublish: () => void;
  onChangeSharedViewCollaborationMode: (mode: "team" | "personal") => void;
  onRetrySharedViewDirectSave: () => void;
  onRefreshBuild: () => void;
  onRestartServer: () => void;
  onCloseServer: () => void;
  onResetView: () => void;
  onSelectViewProfile: (name: string) => void;
  onCreateViewProfile: () => void;
  onChangeTheme: (theme: UiTheme) => void;
  onChangeBaseFontSize: (size: UiPreferences["baseFontSize"]) => void;
  onUnhideField: (fieldName: string) => void;
  onUnhideAllFields: () => void;
  onExpandSidebar?: () => void;
  expandSidebarButtonRef?: RefObject<HTMLButtonElement>;
};

export type ToolbarSnapshot = {
  currentPath: string | null;
  collectionPath: string;
  viewProfiles: string[];
  selectedViewProfileName: string | null;
  activeThemeId: UiTheme;
  baseFontSize: UiPreferences["baseFontSize"];
  rowCount: number;
  visibleCount: number;
  query: string;
  autosaveState: AutosaveState;
  commandSaving: boolean;
  closing: boolean;
  rebuilding: boolean;
  restarting: boolean;
  status: string;
  hiddenFields: string[];
  hiddenFieldLabels: Record<string, string>;
  sharedViewPublishVisible: boolean;
  sharedViewPublishEnabled: boolean;
  sharedViewPublishTooltip: string;
  sharedViewCollaborationMode: "team" | "personal";
  canUsePersonalSharedViewMode: boolean;
  sharedViewModeHelpText: string;
  sharedViewDirectSaveRetryVisible: boolean;
};

const fontSizeOptions: UiPreferences["baseFontSize"][] = [14, 14.5, 15, 16];

function DependencyStatus({ state, retry }: { state: Record<string, string>; retry: () => void }) {
  const messages = Object.values(state);
  const pending = messages.includes("loading");
  const failure = messages.filter(message => message && message !== "loading").join(" / ");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) {
      setSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setSlow(true), 350);
    return () => window.clearTimeout(timer);
  }, [pending]);
  if (failure) return (
    <span role="status" className="dependency-load-status" title={failure}>
      <button type="button" className="ghost-button" aria-label={"重试依赖加载，" + failure} onClick={retry}>
        关联加载失败，重试
      </button>
    </span>
  );
  if (!pending || !slow) return null;
  return <span role="status" className="dependency-load-status">关联数据加载中…</span>;
}

export function Toolbar(props: ToolbarProps) {
  const { snapshot } = props;
  const [hiddenPanelOpen, setHiddenPanelOpen] = useState(false);
  const hiddenPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hiddenPanelOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!hiddenPanelRef.current?.contains(event.target as Node)) setHiddenPanelOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [hiddenPanelOpen]);

  useEffect(() => {
    if (snapshot.hiddenFields.length === 0) setHiddenPanelOpen(false);
  }, [snapshot.hiddenFields]);

  useEffect(() => {
    document.documentElement.dataset.theme = snapshot.activeThemeId;
    document.documentElement.dataset.fontSizeBase = String(snapshot.baseFontSize);
  }, [snapshot.activeThemeId, snapshot.baseFontSize]);

  const autosaveLabel = snapshot.autosaveState === "pending"
    ? "待保存"
    : snapshot.autosaveState === "saving"
      ? "保存中..."
      : snapshot.autosaveState === "error"
        ? "保存失败"
        : snapshot.autosaveState === "blocked-confirmation"
          ? "待确认"
          : "";
  const showHourglassIcon = snapshot.autosaveState === "pending" || snapshot.autosaveState === "saving";
  const AutosaveIcon = showHourglassIcon ? icons.hourglassEmpty : icons.dirty;
  const autosaveIconClassName = snapshot.autosaveState === "saving" ? "toolbar-status-icon spinning" : "toolbar-status-icon";

  return (
    <header className="toolbar">
      {props.onExpandSidebar ? (
        <button
          aria-controls="app-sidebar"
          aria-expanded="false"
          aria-label="展开侧边栏"
          className="ghost-button icon-button toolbar-expand-sidebar-button"
          onClick={props.onExpandSidebar}
          ref={props.expandSidebarButtonRef}
          title="展开侧边栏"
          type="button"
        >
          <icons.expandSidebar aria-hidden="true" size={16} />
        </button>
      ) : null}
      <div className="toolbar-title">
        <strong>{snapshot.currentPath ?? "No file selected"}</strong>
        <span>{snapshot.collectionPath}</span>
      </div>
      <ExpandableSearch className="search-box" value={snapshot.query} alwaysExpanded onChange={props.onQueryChange} placeholder="搜索当前表格" />
      <div className="toolbar-search-actions">
        {snapshot.sharedViewPublishVisible ? (
          <button
            aria-label="保存团队共享视图"
            className={snapshot.sharedViewPublishEnabled
              ? "ghost-button icon-button toolbar-action-button toolbar-shared-publish-button is-dirty"
              : "ghost-button icon-button toolbar-action-button toolbar-shared-publish-button"}
            disabled={!snapshot.sharedViewPublishEnabled}
            onClick={props.onSaveSharedViewPublish}
            title={snapshot.sharedViewPublishTooltip}
            type="button"
          >
            <icons.save size={16} />
          </button>
        ) : null}
      </div>
      <div className="toolbar-spacer" />
      <DependencyStatus state={props.dependencyLoadState} retry={props.onRetryDependencies} />
      <span className="row-count">Visible {snapshot.visibleCount} / Total {snapshot.rowCount}</span>
      {autosaveLabel ? (
        <span className="dirty-pill">
          <AutosaveIcon size={14} className={autosaveIconClassName} />
          {autosaveLabel}
        </span>
      ) : null}
      {snapshot.status ? <span className="status-text">{snapshot.status}</span> : null}
      <div className="toolbar-profile-picker">
        <Select.Root value={snapshot.selectedViewProfileName ?? "__local__"} onValueChange={props.onSelectViewProfile}>
          <Select.Trigger className="select-trigger toolbar-profile-select-trigger" aria-label="View profile">
            <Select.Value />
            <Select.Icon asChild><icons.chevronDown size={16} /></Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Content className="menu-content select-content toolbar-profile-select-content" position="popper" sideOffset={6}>
              <Select.Viewport>
                <Select.Item className="menu-item" value="__local__">
                  <Select.ItemText>浏览器本地</Select.ItemText>
                </Select.Item>
                {snapshot.viewProfiles.map((profile) => (
                  <Select.Item className="menu-item" key={profile} value={profile}>
                    <Select.ItemText>{profile}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.Viewport>
            </Select.Content>
          </Select.Portal>
        </Select.Root>
        <button className="ghost-button icon-button toolbar-action-button" onClick={props.onCreateViewProfile} title="新建视图配置" type="button">
          <icons.addField size={16} />
        </button>
      </div>
      <div className="toolbar-hidden-fields" ref={hiddenPanelRef}>
        <button
          aria-label={snapshot.hiddenFields.length > 0 ? `Hidden fields (${snapshot.hiddenFields.length})` : "Hidden fields"}
          className="ghost-button icon-button toolbar-action-button"
          disabled={snapshot.hiddenFields.length === 0}
          onClick={() => setHiddenPanelOpen((open) => !open)}
          title={snapshot.hiddenFields.length > 0 ? `Hidden fields (${snapshot.hiddenFields.length})` : "Hidden fields"}
          type="button"
        >
          <icons.hidden size={16} />
        </button>
        {hiddenPanelOpen ? (
          <div className="hidden-fields-panel">
            <div className="hidden-fields-header">
              <strong>Hidden fields</strong>
              <button className="ghost-button compact" onClick={props.onUnhideAllFields} type="button">Restore all</button>
            </div>
            <div className="hidden-fields-list">
              {snapshot.hiddenFields.map((fieldName) => (
                <button className="hidden-field-item" key={fieldName} onClick={() => props.onUnhideField(fieldName)} type="button">
                  <span>{snapshot.hiddenFieldLabels[fieldName] ?? fieldName}</span>
                  <small>Restore</small>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <button
        aria-label="Reset view"
        className="ghost-button icon-button toolbar-action-button caution-button"
        onClick={props.onResetView}
        title="Reset view"
        type="button"
      >
        <icons.reset size={16} />
      </button>
      <Popover.Root>
        <Popover.Trigger asChild>
          <button
            aria-label="外观设置"
            className="ghost-button icon-button toolbar-action-button toolbar-settings-button"
            disabled={snapshot.closing || snapshot.commandSaving}
            title="外观设置"
            type="button"
          >
            <icons.settings size={16} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content className="menu-content appearance-popover-content" sideOffset={6} align="end">
            <div className="appearance-popover">
              <section className="appearance-section" aria-label="Theme settings">
                <div className="appearance-section-header">
                  <strong>主题</strong>
                  <span>{snapshot.activeThemeId === "dark" ? "深色" : "浅色"}</span>
                </div>
                <div className="appearance-segmented-control" role="group" aria-label="Theme">
                  <button
                    aria-pressed={snapshot.activeThemeId === "light"}
                    className={snapshot.activeThemeId === "light" ? "appearance-segment is-active" : "appearance-segment"}
                    data-theme-option="light"
                    onClick={() => props.onChangeTheme("light")}
                    type="button"
                  >
                    浅色
                  </button>
                  <button
                    aria-pressed={snapshot.activeThemeId === "dark"}
                    className={snapshot.activeThemeId === "dark" ? "appearance-segment is-active" : "appearance-segment"}
                    data-theme-option="dark"
                    onClick={() => props.onChangeTheme("dark")}
                    type="button"
                  >
                    深色
                  </button>
                </div>
              </section>
              <section className="appearance-section" aria-label="Base font size settings">
                <div className="appearance-section-header">
                  <strong>基础字号</strong>
                  <span>{snapshot.baseFontSize}px</span>
                </div>
                <div className="appearance-segmented-control" role="group" aria-label="Base font size">
                  {fontSizeOptions.map((size) => (
                    <button
                      aria-pressed={snapshot.baseFontSize === size}
                      className={snapshot.baseFontSize === size ? "appearance-segment is-active" : "appearance-segment"}
                      data-font-size-option={String(size)}
                      key={size}
                      onClick={() => props.onChangeBaseFontSize(size)}
                      type="button"
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </section>
              <section className="appearance-section" aria-label="Shared view collaboration mode settings">
                <div className="appearance-section-header">
                  <strong>协作模式</strong>
                  <span>{snapshot.sharedViewCollaborationMode === "personal" ? "个人模式" : "团队模式"}</span>
                </div>
                <div className="appearance-segmented-control" role="group" aria-label="Shared view collaboration mode">
                  <button
                    aria-pressed={snapshot.sharedViewCollaborationMode === "team"}
                    className={snapshot.sharedViewCollaborationMode === "team" ? "appearance-segment is-active" : "appearance-segment"}
                    onClick={() => props.onChangeSharedViewCollaborationMode("team")}
                    type="button"
                  >
                    团队模式
                  </button>
                  <button
                    aria-pressed={snapshot.sharedViewCollaborationMode === "personal"}
                    className={snapshot.sharedViewCollaborationMode === "personal" ? "appearance-segment is-active" : "appearance-segment"}
                    disabled={!snapshot.canUsePersonalSharedViewMode}
                    onClick={() => props.onChangeSharedViewCollaborationMode("personal")}
                    title={!snapshot.canUsePersonalSharedViewMode ? "需先选择或创建命名视图配置" : "共享视图改动将直接保存到项目"}
                    type="button"
                  >
                    个人模式
                  </button>
                </div>
                <p className="appearance-section-help">{snapshot.sharedViewModeHelpText}</p>
                {snapshot.sharedViewDirectSaveRetryVisible ? (
                  <button className="ghost-button compact" onClick={props.onRetrySharedViewDirectSave} type="button">
                    重试共享视图保存
                  </button>
                ) : null}
              </section>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <button
        aria-label="刷新构建"
        className={snapshot.rebuilding ? "ghost-button toolbar-rebuild-button" : "ghost-button icon-button toolbar-rebuild-button"}
        disabled={snapshot.rebuilding || snapshot.restarting || snapshot.closing || snapshot.commandSaving}
        onClick={props.onRefreshBuild}
        title="刷新构建"
        type="button"
      >
        <icons.refresh size={16} />
        {snapshot.rebuilding ? "构建中..." : null}
      </button>
      <button
        aria-label="重启服务"
        className={snapshot.restarting ? "ghost-button toolbar-restart-button" : "ghost-button icon-button toolbar-restart-button"}
        disabled={snapshot.restarting || snapshot.rebuilding || snapshot.closing || snapshot.commandSaving}
        onClick={props.onRestartServer}
        title="重启服务"
        type="button"
      >
        <icons.reset size={16} />
        {snapshot.restarting ? "重启中..." : null}
      </button>
      <button
        aria-label="关闭服务"
        className={snapshot.closing ? "ghost-button toolbar-close-button" : "ghost-button icon-button toolbar-close-button"}
        disabled={snapshot.closing || snapshot.commandSaving || snapshot.rebuilding || snapshot.restarting}
        onClick={props.onCloseServer}
        title="关闭服务"
        type="button"
      >
        <icons.power size={16} />
        {snapshot.closing ? "关闭中..." : null}
      </button>
    </header>
  );
}
