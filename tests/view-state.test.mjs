import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as viewState from "../src/view/view-state.mjs";

const {
  applyViewOrderDraft,
  clearViewDraft,
  collectionConfigKey,
  hasViewDraft,
  mergeSharedViewWithDraft,
  resolveActiveView,
  resolveCollectionViews,
  resolveDefaultViewId,
} = viewState;

const allView = {
  id: "all",
  name: "全部",
  type: "table",
  query: "",
  filters: { topLevelRules: [], advancedRoot: null },
  sorts: [],
  hidden: [],
  wrapped: [],
  order: [],
  detailOrder: [],
  widths: {},
};

test("collectionConfigKey joins file path and collection path", () => {
  assert.equal(collectionConfigKey("data/runes.json", "$.items"), "data/runes.json:$.items");
});

test("App wires shared view filter bar draft changes through active view drafts", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const filterBarSource = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");
  const sortPopoverSource = await readFile(new URL("../src/components/sort/SortPopover.tsx", import.meta.url), "utf8");
  const multiSelectFilterSource = await readFile(new URL("../src/components/filters/MultiSelectFilterPopover.tsx", import.meta.url), "utf8");
  const booleanFilterSource = await readFile(new URL("../src/components/filters/BooleanFilterPopover.tsx", import.meta.url), "utf8");
  const textFilterSource = await readFile(new URL("../src/components/filters/TextFilterPopover.tsx", import.meta.url), "utf8");

  const mainContentSection = appSource.slice(
    appSource.indexOf("<div className=\"main-content\">"),
    appSource.indexOf("<DataTable"),
  );

  assert.match(appSource, /import \{ ViewFilterBar, type ViewFilterBarSnapshot \} from "\.\/components\/ViewFilterBar";/);
  assert.match(mainContentSection, /<ViewFilterBar/);
  assert.match(appSource, /const viewFilterBarSnapshot = useMemo<ViewFilterBarSnapshot>\(\(\) => \(\{/);
  assert.match(appSource, /view: activeView,/);
  assert.match(appSource, /fields: allFields,/);
  assert.match(appSource, /relationFilterOptions: viewFilterOptions,/);
  assert.match(mainContentSection, /onChangeFilters=\{\(filters\) => updateActiveViewDraft\(\{ filters \}\)\}/);
  assert.match(mainContentSection, /onChangeSorts=\{\(sorts\) => updateActiveViewDraft\(\{ sorts \}\)\}/);
  assert.match(filterBarSource, /export type ViewFilterBarProps = \{/);
  assert.match(filterBarSource, /view: CollectionView \| null;/);
  assert.match(filterBarSource, /relationFilterOptions\?: Record<string, MultiSelectOptionView\[\]>;/);
  assert.match(filterBarSource, /if \(!view\) return null;/);
  assert.match(filterBarSource, /<Popover\.Root\s+open=\{addFilterOpen\}/);
  assert.match(filterBarSource, /add-filter-field-option/);
  assert.match(filterBarSource, /onChangeFilters: \(filters: FilterGroup\) => void;/);
  assert.match(filterBarSource, /createDefaultFilterRule/);
  assert.match(filterBarSource, /import \{[^}]*\boptionsForField\b[^}]*\bresolveFieldType\b[^}]*\} from "\.\/filters\/filter-rule-ui";/);
  assert.match(filterBarSource, /const fieldType = resolveFieldType\(field, displayTypes, fieldViewConfigs, fieldTypes\);/);
  assert.match(filterBarSource, /optionsForField\(rule\.field, fieldType, fieldViewConfigs, relationFilterOptions\)/);
  assert.match(appSource, /viewConfig\.relations\[buildRelationKey\(\{ sourceFile: selectedPath, sourceCollection: collectionPath, fieldPath: \[field\] \}\)\]/);
  assert.match(appSource, /relationOptions\[relationKey\] \?\? \[\]/);
  assert.match(appSource, /buildValueFilterOptions\(field, projectedRows, fieldViewConfigs\[field\], fieldType\)/);
  assert.match(sortPopoverSource, /onChangeSorts\(nextSorts\)/);
  assert.match(sortPopoverSource, /sorts\.map/);
  assert.match(booleanFilterSource, /onClick=\{deleteRule\}/);
  assert.doesNotMatch(booleanFilterSource, /operator: "is_empty"/);

  for (const source of [filterBarSource, sortPopoverSource, multiSelectFilterSource, booleanFilterSource, textFilterSource]) {
    assert.doesNotMatch(source, /高级筛选|合并筛选|嵌套筛选|filter merge|advanced filter/i);
  }
});

test("data table exposes stable rectangle selection data attributes", async () => {
  const dataTableSource = await readFile(new URL("../src/table/DataTable.tsx", import.meta.url), "utf8");
  const tableColumnsSource = await readFile(new URL("../src/table/table-columns.tsx", import.meta.url), "utf8");
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(dataTableSource, /data-view-row-index=/);
  assert.match(dataTableSource, /data-visible-column-index=/);
  assert.match(dataTableSource, /data-cell-selected=/);
  assert.match(dataTableSource, /data-cell-selection-role=/);
  assert.match(tableColumnsSource, /data-cell-role="title-action"/);
  assert.match(stylesSource, /data-cell-selected="true"/);
  assert.match(stylesSource, /data-cell-selection-role="anchor"/);
  assert.match(stylesSource, /\.text-cell-display-layer\s*\{/);
  assert.match(stylesSource, /cursor:\s*default/);
  assert.match(stylesSource, /user-select:\s*none/);
});

test("option field editor exposes table-scoped open state hooks for bulk clear coordination", async () => {
  const optionFieldEditorSource = await readFile(new URL("../src/table/OptionFieldEditor.tsx", import.meta.url), "utf8");
  const dataTableSource = await readFile(new URL("../src/table/DataTable.tsx", import.meta.url), "utf8");

  assert.match(optionFieldEditorSource, /onOpenStateChange/);
  assert.match(optionFieldEditorSource, /surface !== "table"/);
  assert.match(dataTableSource, /activeOptionFieldCellId/);
  assert.match(dataTableSource, /closeActiveOptionField/);
});

test("App compares view filters with sameViewFilters instead of sameFilterGroup", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /function sameViewFilters\(/);
  assert.doesNotMatch(appSource, /function sameFilterGroup\(/);
});

test("handleAddFilter reuses an existing top-level rule for the same field", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const section = appSource.slice(
    appSource.indexOf("function handleAddFilter"),
    appSource.indexOf("function handleCommitMultiSelectOptionFieldDraft"),
  );

  assert.match(section, /const existingRule = currentRules\.find\(\(rule\) => rule\.field === fieldName\)/);
  assert.match(section, /setPendingOpenFilterRuleId\(existingRule\.id\)/);
  assert.match(section, /if \(existingRule\) \{/);
});

test("ViewFilterBar renders advanced filter chip and does not dedupe fields", async () => {
  const filterBarSource = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");

  assert.match(filterBarSource, /advancedRoot/);
  assert.match(filterBarSource, /AdvancedFilterPanel/);
  assert.doesNotMatch(filterBarSource, /fields\.filter\(\(field\) => !visibleFilterRules\.some\(\(rule\) => rule\.field === field\)\)/);
});

test("ViewFilterBar reopens an existing quick filter chip instead of creating a duplicate id locally", async () => {
  const filterBarSource = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");

  assert.match(filterBarSource, /const existingRule = visibleFilterRules\.find\(\(rule\) => rule\.field === field\)/);
  assert.match(filterBarSource, /if \(existingRule\) setOpenRuleId\(existingRule\.id\)/);
});

test("FilterActionMenu exposes merge into advanced filter action", async () => {
  const source = await readFile(new URL("../src/components/filters/FilterActionMenu.tsx", import.meta.url), "utf8");

  assert.match(source, /合并到高级筛选中/);
});

test("pendingOpenFilterRuleId only targets top-level quick chips", async () => {
  const source = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");

  assert.match(source, /topLevelRules/);
  assert.doesNotMatch(source, /advancedRoot\.children\.some\(\(rule\) => rule\.id === autoOpenRuleId\)/);
});

test("mergeSharedViewWithDraft overlays only normalized draft fields", () => {
  const sharedView = {
    ...allView,
    id: "damage",
    name: "Damage",
    query: "base",
    hidden: ["internal"],
  };

  assert.deepEqual(mergeSharedViewWithDraft(sharedView, {
    id: "ignored",
    name: "Ignored",
    type: "board",
    query: "fire",
    hidden: ["icon"],
    widths: { power: 120.6 },
  }), {
    ...sharedView,
    query: "fire",
    hidden: ["icon"],
    widths: { power: 121 },
  });
});

test("mergeSharedViewWithDraft keeps duplicate-field rules and advancedRoot", () => {
  const sharedView = {
    ...allView,
    filters: {
      topLevelRules: [],
      advancedRoot: null,
    },
  };

  const merged = mergeSharedViewWithDraft(sharedView, {
    filters: {
      topLevelRules: [
        { kind: "rule", id: "a", field: "skill_category", operator: "is", value: "general" },
        { kind: "rule", id: "b", field: "skill_category", operator: "is_not", value: "summon" },
      ],
      advancedRoot: null,
    },
  });

  assert.equal(merged.filters.topLevelRules.length, 2);
  assert.deepEqual(merged.filters.advancedRoot, null);
});

test("applyViewOrderDraft reorders known ids and appends missing views", () => {
  const views = [
    { id: "all" },
    { id: "damage" },
    { id: "utility" },
  ];

  assert.deepEqual(applyViewOrderDraft(views, ["utility", "missing", "damage"]).map((view) => view.id), [
    "utility",
    "damage",
    "all",
  ]);
});

test("resolveActiveView prefers last active then default then first view", () => {
  const views = [
    { id: "all" },
    { id: "damage" },
    { id: "utility" },
  ];

  assert.deepEqual(resolveActiveView(views, "damage", "utility"), { id: "damage" });
  assert.deepEqual(resolveActiveView(views, "missing", "utility"), { id: "utility" });
  assert.deepEqual(resolveActiveView(views, "missing", "also-missing"), { id: "all" });
  assert.equal(resolveActiveView([], "damage", "utility"), null);
});

test("resolveCollectionViews creates default all view when collection is missing or empty", () => {
  assert.deepEqual(resolveCollectionViews({ collections: {} }, "data/runes.json:$"), [allView]);
  assert.deepEqual(resolveCollectionViews({
    collections: {
      "data/runes.json:$": { views: [] },
    },
  }, "data/runes.json:$"), [allView]);
});

test("resolveDefaultViewId falls back when configured default is missing", () => {
  const config = {
    collections: {
      "data/runes.json:$": {
        defaultViewId: "missing",
        views: [
          { ...allView, id: "all" },
          { ...allView, id: "damage" },
        ],
      },
    },
  };

  assert.equal(resolveDefaultViewId(config, "data/runes.json:$"), "all");
  config.collections["data/runes.json:$"].defaultViewId = "damage";
  assert.equal(resolveDefaultViewId(config, "data/runes.json:$"), "damage");
});

test("clearViewDraft preserves other view drafts and clears collection order draft", () => {
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "damage" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
        utility: { hidden: ["debug"] },
      },
      "data/keywords.json:$": {
        all: { query: "shadow" },
      },
    },
    viewOrderDrafts: {
      "data/runes.json:$": ["utility", "damage"],
      "data/keywords.json:$": ["all"],
    },
  };

  const next = clearViewDraft(draftState, "data/runes.json:$", "damage");

  assert.notEqual(next, draftState);
  assert.deepEqual(next, {
    lastActiveViews: { "data/runes.json:$": "damage" },
    structureDrafts: {},
    viewDrafts: {
      "data/runes.json:$": {
        utility: { hidden: ["debug"] },
      },
      "data/keywords.json:$": {
        all: { query: "shadow" },
      },
    },
    viewOrderDrafts: {
      "data/keywords.json:$": ["all"],
    },
  });
  assert.deepEqual(draftState.viewDrafts["data/runes.json:$"].damage, { query: "fire" });
});

test("hasViewDraft detects view draft, collection order draft, or structure draft", () => {
  const draftState = {
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
      },
    },
    viewOrderDrafts: {
      "data/keywords.json:$": ["all"],
    },
    structureDrafts: {
      "data/skills.json:$": {
        items: [{ kind: "group", groupId: "combat", viewIds: ["all"] }],
      },
    },
  };

  assert.equal(hasViewDraft(draftState, "data/runes.json:$", "damage"), true);
  assert.equal(hasViewDraft(draftState, "data/keywords.json:$", "all"), true);
  assert.equal(hasViewDraft(draftState, "data/skills.json:$", "all"), true);
  assert.equal(hasViewDraft(draftState, "data/runes.json:$", "utility"), false);
});

test("resetActiveSharedViewDraft clears active draft and reports remaining dirty state", () => {
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "damage" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
      },
      "data/keywords.json:$": {
        all: { query: "shadow" },
      },
    },
    viewOrderDrafts: {
      "data/runes.json:$": ["damage", "all"],
    },
    structureDrafts: {
      "data/runes.json:$": {
        items: [{ kind: "view", viewId: "damage" }, { kind: "view", viewId: "all" }],
      },
    },
  };

  assert.equal(typeof viewState.resetActiveSharedViewDraft, "function");

  const result = viewState.resetActiveSharedViewDraft(draftState, "data/runes.json:$", "damage");

  assert.deepEqual(result, {
    draftState: {
      lastActiveViews: { "data/runes.json:$": "damage" },
      viewDrafts: {
        "data/keywords.json:$": {
          all: { query: "shadow" },
        },
      },
      viewOrderDrafts: {},
      structureDrafts: {},
    },
    dirty: true,
  });

  assert.deepEqual(viewState.resetActiveSharedViewDraft(result.draftState, "data/keywords.json:$", "all"), {
    draftState: {
      lastActiveViews: { "data/runes.json:$": "damage" },
      viewDrafts: {},
      viewOrderDrafts: {},
      structureDrafts: {},
    },
    dirty: false,
  });
});

test("createSharedViewConfig inserts snapshot after active view without clearing active draft", () => {
  assert.equal(typeof viewState.createSharedViewConfig, "function");
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "All" },
          { ...allView, id: "damage", name: "Damage", query: "base" },
        ],
      },
    },
  };
  const activeSnapshot = { ...allView, id: "damage", name: "Damage", query: "fire", hidden: ["debug"] };
  const result = viewState.createSharedViewConfig(config, "data/runes.json:$", "damage", activeSnapshot);

  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => item.view.id), [
    "all",
    "damage",
    result.view.id,
  ]);
  assert.equal(result.view.id, "view-1");
  assert.equal(result.view.name, "Damage copy");
  assert.equal(result.view.query, "fire");
  assert.deepEqual(result.view.hidden, ["debug"]);
  assert.deepEqual(config.collections["data/runes.json:$"].views.map((view) => view.id), ["all", "damage"]);
});

test("createSharedViewConfig preserves an explicit duplicate name base and appends numeric suffixes on conflict", () => {
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "全部" },
          { ...allView, id: "damage", name: "构筑" },
          { ...allView, id: "damage-copy", name: "构筑 副本" },
        ],
      },
    },
  };

  const result = viewState.createSharedViewConfig(config, "data/runes.json:$", "damage", {
    ...allView,
    id: "damage",
    name: "构筑",
  }, {
    nameBase: "构筑 副本",
  });

  assert.equal(result.view.name, "构筑 副本 2");
});

test("createSharedViewConfig uses neutral incremental ids instead of inheriting source semantics", () => {
  const config = {
    version: 1,
    collections: {
      "data/skills.json:skills": {
        defaultViewId: "tag-melee-copy-copy-2",
        views: [
          { ...allView, id: "tag-melee-copy-copy-2", name: "近战" },
          { ...allView, id: "view-1", name: "旧副本" },
          { ...allView, id: "view-2", name: "旧副本 2" },
        ],
      },
    },
  };

  const result = viewState.createSharedViewConfig(config, "data/skills.json:skills", "tag-melee-copy-copy-2", {
    ...allView,
    id: "tag-melee-copy-copy-2",
    name: "近战",
  }, {
    nameBase: "近战 副本",
  });

  assert.equal(result.view.id, "view-3");
  assert.equal(result.view.name, "近战 副本");
});

test("updateSharedViewIconConfig updates only the target shared view icon", () => {
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        items: [
          { kind: "view", icon: "borderAll", view: { ...allView, id: "all", name: "All" } },
          {
            kind: "group",
            id: "combat",
            name: "Combat",
            views: [
              { kind: "view", icon: "json", view: { ...allView, id: "damage", name: "Damage" } },
              { kind: "view", icon: "filter", view: { ...allView, id: "utility", name: "Utility" } },
            ],
          },
        ],
      },
    },
  };

  const next = viewState.updateSharedViewIconConfig(config, "data/runes.json:$", "damage", "settings");
  assert.equal(next.collections["data/runes.json:$"].items[0].icon, "borderAll");
  assert.equal(next.collections["data/runes.json:$"].items[1].views[0].icon, "settings");
  assert.equal(next.collections["data/runes.json:$"].items[1].views[1].icon, "filter");
});

test("saveSharedViewDraftsToConfig keeps top-level icons when applying a flat order draft", () => {
  const result = viewState.saveSharedViewDraftsToConfig({
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        items: [
          { kind: "view", icon: "streamlineMicroSolidBell", view: { ...allView, id: "all", name: "All" } },
          { kind: "view", icon: "streamlineMicroLineLeaf26423", view: { ...allView, id: "damage", name: "Damage" } },
          { kind: "view", icon: "json", view: { ...allView, id: "utility", name: "Utility" } },
        ],
      },
    },
  }, {
    lastActiveViews: {},
    viewDrafts: {},
    viewOrderDrafts: {
      "data/runes.json:$": ["utility", "damage", "all"],
    },
    structureDrafts: {},
  }, "data/runes.json:$", "all");

  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => item.icon), [
    "json",
    "streamlineMicroLineLeaf26423",
    "streamlineMicroSolidBell",
  ]);
});

test("renameSharedViewConfig keeps top-level view icons", () => {
  const result = viewState.renameSharedViewConfig({
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        items: [
          { kind: "view", icon: "json", view: { ...allView, id: "all", name: "All" } },
          { kind: "view", icon: "shield", view: { ...allView, id: "damage", name: "Damage" } },
        ],
      },
    },
  }, "data/runes.json:$", "damage", "Damage renamed");

  assert.equal(result.collections["data/runes.json:$"].items[0].icon, "json");
  assert.equal(result.collections["data/runes.json:$"].items[1].icon, "shield");
  assert.equal(result.collections["data/runes.json:$"].items[1].view.name, "Damage renamed");
});

test("deleteSharedViewConfig keeps remaining top-level view icons", () => {
  const result = viewState.deleteSharedViewConfig({
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        items: [
          { kind: "view", icon: "json", view: { ...allView, id: "all", name: "All" } },
          { kind: "view", icon: "shield", view: { ...allView, id: "damage", name: "Damage" } },
          { kind: "view", icon: "filter", view: { ...allView, id: "utility", name: "Utility" } },
        ],
      },
    },
  }, {
    lastActiveViews: { "data/runes.json:$": "all" },
    viewDrafts: {},
    viewOrderDrafts: {},
    structureDrafts: {},
  }, "data/runes.json:$", "damage");

  assert.equal(result.deleted, true);
  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => item.icon), ["json", "filter"]);
});

test("deleteSharedViewConfig refuses last view and selects adjacent replacement", () => {
  assert.equal(typeof viewState.deleteSharedViewConfig, "function");
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "All" },
          { ...allView, id: "damage", name: "Damage" },
          { ...allView, id: "utility", name: "Utility" },
        ],
      },
    },
  };
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "damage" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
        utility: { query: "support" },
      },
    },
    viewOrderDrafts: {
      "data/runes.json:$": ["utility", "damage", "all"],
    },
  };

  const result = viewState.deleteSharedViewConfig(config, draftState, "data/runes.json:$", "damage");

  assert.equal(result.deleted, true);
  assert.equal(result.nextActiveViewId, "utility");
  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => item.view.id), ["all", "utility"]);
  assert.deepEqual(result.draftState, {
    lastActiveViews: { "data/runes.json:$": "utility" },
    structureDrafts: {},
    viewDrafts: {
      "data/runes.json:$": {
        utility: { query: "support" },
      },
    },
    viewOrderDrafts: {},
  });

  const single = {
    version: 1,
    collections: {
      "data/keywords.json:$": {
        defaultViewId: "all",
        views: [{ ...allView, id: "all" }],
      },
    },
  };
  assert.deepEqual(
    viewState.deleteSharedViewConfig(single, draftState, "data/keywords.json:$", "all"),
    {
      config: single,
      draftState,
      deleted: false,
      nextActiveViewId: "all",
    },
  );
});

test("deleteSharedViewConfig keeps current active view when deleting a different tab", () => {
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "All" },
          { ...allView, id: "damage", name: "Damage" },
          { ...allView, id: "utility", name: "Utility" },
        ],
      },
    },
  };
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "all" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
      },
    },
    viewOrderDrafts: {},
  };

  const result = viewState.deleteSharedViewConfig(config, draftState, "data/runes.json:$", "damage");

  assert.equal(result.deleted, true);
  assert.equal(result.nextActiveViewId, "all");
  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => item.view.id), ["all", "utility"]);
  assert.deepEqual(result.draftState, {
    lastActiveViews: { "data/runes.json:$": "all" },
    structureDrafts: {},
    viewDrafts: {},
    viewOrderDrafts: {},
  });
});

test("draftSharedViewOrder stores normalized order without saving shared config", () => {
  assert.equal(typeof viewState.draftSharedViewOrder, "function");
  const draftState = {
    lastActiveViews: {},
    viewDrafts: {},
    viewOrderDrafts: {},
  };
  const views = [
    { id: "all" },
    { id: "damage" },
    { id: "utility" },
  ];

  assert.deepEqual(viewState.draftSharedViewOrder(draftState, "data/runes.json:$", views, ["utility", "missing", "damage"]), {
    lastActiveViews: {},
    structureDrafts: {},
    viewDrafts: {},
    viewOrderDrafts: {
      "data/runes.json:$": ["utility", "damage", "all"],
    },
  });
});

test("saveSharedViewDraftsToConfig applies active draft and order draft then clears them", () => {
  assert.equal(typeof viewState.saveSharedViewDraftsToConfig, "function");
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "All" },
          { ...allView, id: "damage", name: "Damage", query: "base" },
          { ...allView, id: "utility", name: "Utility" },
        ],
      },
    },
  };
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "damage" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire", sorts: [{ id: "sort:power", field: "power", direction: "desc" }] },
      },
      "data/keywords.json:$": {
        all: { query: "shadow" },
      },
    },
    viewOrderDrafts: {
      "data/runes.json:$": ["utility", "damage", "all"],
      "data/keywords.json:$": ["all"],
    },
    structureDrafts: {
      "data/runes.json:$": {
        items: [{ kind: "group", groupId: "combat", name: "战斗", viewIds: ["utility", "damage"] }, { kind: "view", viewId: "all" }],
      },
    },
  };

  const result = viewState.saveSharedViewDraftsToConfig(config, draftState, "data/runes.json:$", "damage");

  assert.equal(result.config.collections["data/runes.json:$"].items[0].kind, "group");
  assert.deepEqual(result.config.collections["data/runes.json:$"].items[0].views.map((view) => [view.view.id, view.view.query, view.icon]), [
    ["utility", "", "borderAll"],
    ["damage", "fire", "borderAll"],
  ]);
  assert.deepEqual(result.config.collections["data/runes.json:$"].items[0].views[1].view.sorts, [
    { id: "sort:power", field: "power", direction: "desc" },
  ]);
  assert.deepEqual(result.config.collections["data/runes.json:$"].items[1], { kind: "view", icon: "borderAll", view: { ...allView, id: "all", name: "All" } });
  assert.deepEqual(result.draftState, {
    lastActiveViews: { "data/runes.json:$": "damage" },
    structureDrafts: {},
    viewDrafts: {
      "data/keywords.json:$": {
        all: { query: "shadow" },
      },
    },
    viewOrderDrafts: {
      "data/keywords.json:$": ["all"],
    },
  });
});

test("saveSharedViewDraftsToConfig only persists the explicit active shared view draft for the target collection", () => {
  const config = {
    version: 1,
    collections: {
      "data/runes.json:$": {
        defaultViewId: "all",
        views: [
          { ...allView, id: "all", name: "All" },
          { ...allView, id: "damage", name: "Damage", query: "base" },
          { ...allView, id: "utility", name: "Utility", query: "support" },
        ],
      },
    },
  };
  const draftState = {
    lastActiveViews: { "data/runes.json:$": "damage" },
    viewDrafts: {
      "data/runes.json:$": {
        damage: { query: "fire" },
        utility: { query: "shield" },
      },
    },
    viewOrderDrafts: {
      "data/runes.json:$": ["damage", "utility", "all"],
    },
  };

  const result = viewState.saveSharedViewDraftsToConfig(config, draftState, "data/runes.json:$", "damage");

  assert.deepEqual(result.config.collections["data/runes.json:$"].items.map((item) => [item.view.id, item.view.query]), [
    ["damage", "fire"],
    ["utility", "support"],
    ["all", ""],
  ]);
  assert.deepEqual(result.draftState, {
    lastActiveViews: { "data/runes.json:$": "damage" },
    structureDrafts: {},
    viewDrafts: {
      "data/runes.json:$": {
        utility: { query: "shield" },
      },
    },
    viewOrderDrafts: {},
  });
  assert.equal(result.dirty, true);
});

test("updateSharedViewConfig materializes a missing collection and persists the active all view snapshot", () => {
  assert.equal(typeof viewState.updateSharedViewConfig, "function");
  const result = viewState.updateSharedViewConfig(
    { version: 1, collections: {} },
    "data/affixes.json:affixes",
    "all",
    {
      ...allView,
      sorts: [{ id: "sort:affix_id", field: "affix_id", direction: "asc" }],
      filters: {
        topLevelRules: [{ id: "rule:role", kind: "rule", field: "role", operator: "is", value: "primary" }],
        advancedRoot: null,
      },
    },
  );

  assert.deepEqual(result.collections["data/affixes.json:affixes"], {
    defaultViewId: "all",
    items: [{
      kind: "view",
      icon: "borderAll",
      view: {
        ...allView,
        sorts: [{ id: "sort:affix_id", field: "affix_id", direction: "asc" }],
        filters: {
          topLevelRules: [{ id: "rule:role", kind: "rule", field: "role", operator: "is", value: "primary" }],
          advancedRoot: null,
        },
      },
    }],
  });
});

test("App dirty state treats structure drafts as shared view dirty", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /draftSource\.viewOrderDrafts\?\.\[activeCollectionKey\]\?\.length/);
  assert.match(appSource, /draftSource\.structureDrafts\?\.\[activeCollectionKey\]\?\.items\?\.length/);
  assert.match(appSource, /setStatus\("已创建视图组"\)/);
  assert.match(appSource, /setStatus\("已在组内创建视图"\)/);
});

test("view tabs icon updates do not go through saveSharedViewDraftsToConfig", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.match(appSource, /async function handleUpdateSharedViewIcon/);
  const updateStart = appSource.indexOf("async function handleUpdateSharedViewIcon");
  const deleteStart = appSource.indexOf("async function handleDeleteSharedView");
  assert.notEqual(updateStart, -1);
  assert.notEqual(deleteStart, -1);
  const updateSource = appSource.slice(updateStart, deleteStart);
  assert.doesNotMatch(updateSource, /saveSharedViewDraftsToConfig/);
});

test("persistChanges and primary-key sync keep shared view drafts behind explicit save-for-everyone actions", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /async function handleSaveViewForEveryone\(\)/);
  assert.doesNotMatch(appSource, /if \(viewDraftDirty\) await handleSaveViewForEveryone\(\);/);

  const primaryKeySyncSection = appSource.slice(
    appSource.indexOf("async function confirmPrimaryKeySyncSave()"),
    appSource.indexOf("async function handleCloseServer()"),
  );
  assert.ok(primaryKeySyncSection.includes("await flushPendingProfileSave();"));
  assert.ok(!primaryKeySyncSection.includes("setViewDraftDirty(false);"));
});

test("shared view reset uses draft-only reset instead of global view reset", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const resetSharedViewSection = appSource.slice(
    appSource.indexOf("function handleResetSharedViewDraft()"),
    appSource.indexOf("async function handleSaveViewForEveryone()"),
  );

  assert.match(resetSharedViewSection, /resetActiveSharedViewDraft/);
  assert.doesNotMatch(resetSharedViewSection, /handleResetView\(\)/);
  assert.doesNotMatch(resetSharedViewSection, /writeLocalViewState/);
  assert.doesNotMatch(resetSharedViewSection, /setSidebarWidth/);
});

test("global reset clears personal view layout without touching shared drafts", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const resetViewSection = appSource.slice(
    appSource.indexOf("function handleResetView()"),
    appSource.indexOf("function updateSharedViewDraftState"),
  );

  assert.match(resetViewSection, /resetViewLayoutState/);
  assert.match(resetViewSection, /writeLocalViewState/);
  assert.doesNotMatch(resetViewSection, /resetActiveSharedViewDraft/);
  assert.doesNotMatch(resetViewSection, /writeLocalSharedViewDrafts/);
});

test("deleting a shared view also clears the matching personal view layout state", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const deleteViewSection = appSource.slice(
    appSource.indexOf("async function handleDeleteSharedView"),
    appSource.indexOf("function handleReorderSharedViews"),
  );

  assert.match(deleteViewSection, /draft\.viewLayouts/);
  assert.match(deleteViewSection, /deleteLocalViewState/);
});

test("toolbar autosave state excludes shared view draft dirty while global unsaved state includes it", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const toolbarSection = appSource.slice(
    appSource.indexOf("<Toolbar"),
    appSource.indexOf("<div className=\"main-content\">"),
  );
  const hasUnsavedChangesSection = appSource.slice(
    appSource.indexOf("function hasUnsavedChanges()"),
    appSource.indexOf("async function confirmUnexpectedDisconnect"),
  );

  assert.match(appSource, /const toolbarDirty = dataDirty \|\| viewConfigDirty \|\| profileDirty;/);
  assert.match(appSource, /const globalDirty = toolbarDirty \|\| viewDraftDirty;/);
  assert.match(appSource, /const toolbarSnapshot = useMemo<ToolbarSnapshot>\(\(\) => \(\{/);
  assert.match(appSource, /autosaveState,/);
  assert.match(toolbarSection, /onResetView=\{handleResetView\}/);
  assert.doesNotMatch(toolbarSection, /dirty=\{toolbarDirty\}/);
  assert.doesNotMatch(toolbarSection, /onResetView=\{handleResetSharedViewDraft\}/);
  assert.match(hasUnsavedChangesSection, /viewDraftDirty/);
});

test("autosave architecture removes manual save entry points and old profile timer path", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const toolbarSource = await readFile(new URL("../src/components/Toolbar.tsx", import.meta.url), "utf8");

  assert.match(appSource, /save-coordinator/);
  assert.doesNotMatch(appSource, /async function handleSave\(\)/);
  assert.doesNotMatch(appSource, /async function saveViewConfigOnly\(/);
  assert.doesNotMatch(appSource, /profileSaveTimerRef/);
  assert.doesNotMatch(toolbarSource, /onSave:/);
  assert.doesNotMatch(toolbarSource, /className="primary-button"/);
  assert.doesNotMatch(toolbarSource, /保存中\.\.\." : "保存"/);
});

test("ViewTabs and App block shared view draft mutations while command saving", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");

  for (const handlerName of [
    "handleSelectSharedView",
    "handleCreateSharedView",
    "handleDuplicateSharedView",
    "handleDuplicateSharedViewGroup",
    "handleRenameSharedView",
    "handleDeleteSharedView",
    "handleReorderSharedViews",
    "handleResetSharedViewDraft",
    "handleSaveViewForEveryone",
  ]) {
    const sectionStart = appSource.indexOf(`function ${handlerName}`);
    const asyncSectionStart = appSource.indexOf(`async function ${handlerName}`);
    const start = sectionStart >= 0 ? sectionStart : asyncSectionStart;
    assert.ok(start >= 0, `${handlerName} exists`);
    const endCandidates = [
      appSource.indexOf("\n  function ", start + 1),
      appSource.indexOf("\n  async function ", start + 1),
    ].filter((index) => index > start);
    const end = Math.min(...endCandidates);
    const section = appSource.slice(start, Number.isFinite(end) ? end : undefined);
    assert.match(section, /commandSaving/);
  }

  assert.match(viewTabsSource, /const viewTabsDisabled = commandSaving;/);
  assert.match(viewTabsSource, /Popover\.Root/);
  assert.match(viewTabsSource, /Popover\.Anchor/);
  assert.match(viewTabsSource, /if \(active\) \{\s*seedViewRenameDraft\(view\.id, view\.name\);\s*setOpenMenuViewId\(view\.id\);/);
  assert.doesNotMatch(viewTabsSource, /window\.prompt|prompt\(/);
  assert.match(viewTabsSource, /view-tab-menu-title-input/);
  assert.match(viewTabsSource, /view-tab-menu-icon-trigger/);
  assert.match(viewTabsSource, /onDuplicateView/);
  assert.match(viewTabsSource, /disabled=\{viewTabsDisabled\}/);
  assert.match(viewTabsSource, /if \(viewTabsDisabled\) return;/);

  const updateActiveViewDraftSection = appSource.slice(
    appSource.indexOf("function updateActiveViewDraft"),
    appSource.indexOf("function handleReorderFiles"),
  );
  assert.match(updateActiveViewDraftSection, /if \(commandSaving\) return;/);
});

test("stable text editing structure is wired", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const detailPanelSource = await readFile(new URL("../src/detail/DetailPanel.tsx", import.meta.url), "utf8");
  const cellRendererSource = await readFile(new URL("../src/table/CellRenderer.tsx", import.meta.url), "utf8");
  const dataTableSource = await readFile(new URL("../src/table/DataTable.tsx", import.meta.url), "utf8");
  const tableColumnsSource = await readFile(new URL("../src/table/table-columns.tsx", import.meta.url), "utf8");
  const textCellSurfaceSource = await readFile(new URL("../src/table/TextCellSurface.tsx", import.meta.url), "utf8");
  const backlinkCellViewerSource = await readFile(new URL("../src/table/BacklinkCellViewer.tsx", import.meta.url), "utf8");
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");

  assert.doesNotMatch(detailPanelSource, /key=\{`\$\{props\.fieldName\}:\$\{String\(props\.value \?\? ""\)\}`\}/);
  assert.match(detailPanelSource, /StableTextInput/);
  assert.match(detailPanelSource, /StableTextarea/);
  assert.match(detailPanelSource, /commandSaving: boolean/);

  const editorAppSource = appSource.slice(0, appSource.indexOf("function AutomationSettingsDialog"));
  assert.doesNotMatch(editorAppSource, /const \[saving, setSaving\] = useState\(false\)/);
  assert.match(appSource, /const \[commandSaving, setCommandSaving\] = useState\(false\)/);
  assert.match(appSource, /activeTextEditorRef/);
  assert.match(appSource, /tableTextEditMode/);
  assert.match(appSource, /const enableTableTextEditMode = useCallback\(\(\) => \{/);
  assert.match(appSource, /setTableTextEditMode\(\(current\) => current \? current : true\)/);
  assert.match(appSource, /onEnableTextEditMode: enableTableTextEditMode/);
  const enableTableTextEditModeSection = appSource.slice(
    appSource.indexOf("const enableTableTextEditMode = useCallback(() => {"),
    appSource.indexOf("}, []);", appSource.indexOf("const enableTableTextEditMode = useCallback(() => {")) + "}, []);".length,
  );
  assert.doesNotMatch(enableTableTextEditModeSection, /setTableTextEditMode\(\(value\) => !value\)/);

  assert.match(dataTableSource, /textEditable: boolean/);
  assert.match(dataTableSource, /onEnableTextEditMode\?: \(\) => void;/);
  assert.match(dataTableSource, /const \[activeTextCellId, setActiveTextCellId\] = useState<string \| null>\(null\);/);
  assert.match(dataTableSource, /previous\.textEditable === next\.textEditable/);
  assert.match(dataTableSource, /previous\.onRegisterActiveTextEditor === next\.onRegisterActiveTextEditor/);
  assert.match(tableColumnsSource, /textEditable=\{runtime\.textEditable\}/);
  assert.match(tableColumnsSource, /onEnableTextEditMode: \(\) => void;/);
  assert.match(tableColumnsSource, /const textEditingActive = runtime\.activeTextCellId === cellId;/);
  assert.match(cellRendererSource, /TextCellSurface/);
  assert.match(cellRendererSource, /onEnableTextEditMode\?: \(\) => void;/);
  assert.match(cellRendererSource, /displayType === "Text"[\s\S]+textEditable/);
  assert.match(cellRendererSource, /displayType === "Number"[\s\S]+displayType="Number"/);
  const tableTextCellEditorSource = await readFile(new URL("../src/editing/TableTextCellEditor.tsx", import.meta.url), "utf8");
  const handleKeyDownSection = tableTextCellEditorSource.slice(
    tableTextCellEditorSource.indexOf("function handleKeyDown"),
    tableTextCellEditorSource.indexOf("useEffect(() => () =>"),
  );
  assert.match(textCellSurfaceSource, /data-cell-role="text-editor-overlay"/);
  assert.match(textCellSurfaceSource, /editable-active/);
  assert.match(textCellSurfaceSource, /data-display-type=\{displayType\.toLowerCase\(\)\}/);
  assert.match(textCellSurfaceSource, /data-zero-value=\{isZeroValue \? "true" : "false"\}/);
  assert.match(textCellSurfaceSource, /onEnableEditing\?: \(\) => void;/);
  assert.match(textCellSurfaceSource, /onActivate\(cellId\)/);
  assert.match(textCellSurfaceSource, /onDoubleClick=\{handleRequestEnableEditing\}/);
  assert.doesNotMatch(textCellSurfaceSource, /title=\{textValue\}/);
  assert.doesNotMatch(cellRendererSource, /data-cell-role="content"[\s\S]+title=\{textValue\}/);
  assert.doesNotMatch(tableColumnsSource, /data-cell-role="title-action"[\s\S]+title=/);
  assert.doesNotMatch(backlinkCellViewerSource, /title=\{message\}|title=\{`\$\{item\.title\} \(\$\{item\.sourceFile\}\)`\}/);
  assert.match(backlinkCellViewerSource, /className=\{`multi-select-trigger backlink-trigger field-surface-table/);
  assert.match(backlinkCellViewerSource, /data-cell-role="token-trigger"/);
  assert.doesNotMatch(handleKeyDownSection, /event\.key === "Enter"[\s\S]+flushDraft\(\)/);
  assert.doesNotMatch(cellRendererSource.slice(cellRendererSource.indexOf('displayType === "Select"'), cellRendererSource.indexOf('displayType === "Relation"')), /textEditable/);
  assert.doesNotMatch(cellRendererSource.slice(cellRendererSource.indexOf('displayType === "Multi-select"'), cellRendererSource.indexOf('displayType === "Select"')), /textEditable/);
  assert.doesNotMatch(cellRendererSource.slice(cellRendererSource.indexOf('displayType === "Relation"'), cellRendererSource.indexOf("const textValue")), /textEditable/);

  assert.match(viewTabsSource, /tableTextEditMode/);
  assert.match(viewTabsSource, /onToggleTableTextEditMode/);
  assert.match(viewTabsSource, /title="编辑文本单元格"/);
  assert.match(viewTabsSource, /aria-pressed=\{tableTextEditMode\}/);
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  assert.match(stylesSource, /\.text-cell-display-layer\[data-display-type="number"\]\[data-zero-value="true"\]\s+span\s*\{/);
  assert.match(stylesSource, /opacity:\s*0\.2;/);
});

test("table cell frame structure is centralized in table-columns", async () => {
  const cellRendererSource = await readFile(new URL("../src/table/CellRenderer.tsx", import.meta.url), "utf8");
  const tableColumnsSource = await readFile(new URL("../src/table/table-columns.tsx", import.meta.url), "utf8");
  const tableCellFrameSource = await readFile(new URL("../src/table/TableCellFrame.tsx", import.meta.url), "utf8");

  assert.match(tableCellFrameSource, /export type TableCellContentKind/);
  assert.match(tableCellFrameSource, /export type TableCellLayout = "center" \| "top";/);
  assert.match(tableCellFrameSource, /className="table-cell-frame"/);
  assert.match(tableCellFrameSource, /data-cell-frame-kind/);
  assert.match(tableCellFrameSource, /data-cell-frame-layout/);
  assert.match(tableColumnsSource, /import \{ TableCellFrame, type TableCellContentKind, type TableCellLayout \} from "\.\/TableCellFrame"/);
  assert.match(tableColumnsSource, /tableLayoutMode: "center" \| "top";/);
  assert.match(tableColumnsSource, /function resolveCellFrameMeta/);
  assert.match(tableColumnsSource, /resolveCellFrameMeta\(columnModel, displayType, value, runtime\.tableLayoutMode, runtime\.textEditable, textEditingActive\)/);
  assert.match(tableColumnsSource, /if \(columnModel\.backlinkColumn\) \{[\s\S]+<TableCellFrame kind=\{frameMeta\.kind\} layout=\{frameMeta\.layout\}>/);
  assert.match(tableColumnsSource, /if \(columnModel\.isNested\) \{[\s\S]+<TableCellFrame kind=\{frameMeta\.kind\} layout=\{frameMeta\.layout\}>/);
  assert.match(tableColumnsSource, /if \(columnModel\.isTitle\) \{[\s\S]+<TableCellFrame kind=\{frameMeta\.kind\} layout=\{frameMeta\.layout\}>/);
  assert.match(tableColumnsSource, /return \([\s\S]+<TableCellFrame kind=\{frameMeta\.kind\} layout=\{frameMeta\.layout\}>[\s\S]+<CellRenderer/);
  assert.doesNotMatch(cellRendererSource, /TableCellFrame/);
});

test("backlink chip renderer keeps the wrapped multi-tag contract", async () => {
  const backlinkCellViewerSource = await readFile(new URL("../src/table/BacklinkCellViewer.tsx", import.meta.url), "utf8");
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(backlinkCellViewerSource, /multi-select-trigger backlink-trigger/);
  assert.match(backlinkCellViewerSource, /data-wrap-mode=\{wrapped \? "wrap" : "truncate"\}/);
  assert.match(stylesSource, /\.backlink-chip-button\s*\{[\s\S]*flex-shrink:\s*0;/);
  assert.match(stylesSource, /\.backlink-chips-cell\s*\{[\s\S]*width:\s*100%;/);
});

test("add-filter field picker doubles its maximum height", async () => {
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(stylesSource, /\.add-filter-popover\s*\{[\s\S]*max-height:\s*680px;/);
});

test("filter condition trigger exposes a hover feedback state", async () => {
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(stylesSource, /\.filter-select-trigger:hover\s*\{[\s\S]*background:\s*color-mix\(in srgb, var\(--color-bg-hover\) 78%, white 22%\);/);
});

test("duplicating a shared view copies the current user's personal layout and only drafts visible order when needed", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const duplicateSection = appSource.slice(
    appSource.indexOf("async function handleDuplicateSharedView"),
    appSource.indexOf("async function handleRenameSharedView"),
  );

  assert.match(duplicateSection, /copyViewLayoutState/);
  assert.match(duplicateSection, /nameBase: duplicateNameBase/);
  assert.match(duplicateSection, /insertViewIdAfter/);
  assert.match(duplicateSection, /if \(nextViewOrderDrafts\[activeCollectionKey\]\?\.length\)/);
  assert.doesNotMatch(duplicateSection, /\[result\.view\.id\]:/);
});

test("duplicating a shared view group clones the merged snapshot, drafts, and layouts before focusing the new group", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const duplicateSection = appSource.slice(
    appSource.indexOf("async function handleDuplicateSharedViewGroup"),
    appSource.indexOf("async function handleRenameSharedView"),
  );

  assert.match(duplicateSection, /resolvedCollectionViews\.topLevelItems/);
  assert.match(duplicateSection, /mergeSharedViewWithDraft/);
  assert.match(duplicateSection, /duplicateViewGroupConfig/);
  assert.match(duplicateSection, /sourceToTargetViewIdMap/);
  assert.match(duplicateSection, /duplicatedViewDraftsById/);
  assert.match(duplicateSection, /structuredClone\(sourceDraft\)/);
  assert.match(duplicateSection, /copyViewLayoutState/);
  assert.match(duplicateSection, /let nextProfile = draftProfile;/);
  assert.match(duplicateSection, /profile: nextProfile/);
  assert.match(duplicateSection, /expandedGroupId: result\.group\.id/);
  assert.match(duplicateSection, /setStatus\(layoutCopyFailed \? "视图组已复制，但部分布局复制失败" : "已复制视图组"\)/);
});

test("ViewTabs and ViewFilterBar expose shared view controls in the expected rows", async () => {
  const viewTabsSource = `${await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8")}\n${await readFile(new URL("../src/components/SharedViewIconPicker.tsx", import.meta.url), "utf8")}`;
  const toolbarSource = await readFile(new URL("../src/components/Toolbar.tsx", import.meta.url), "utf8");
  const filterBarSource = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(viewTabsSource, /onToggleFilterBar/);
  assert.match(viewTabsSource, /onToggleTableTextEditMode/);
  assert.doesNotMatch(viewTabsSource, /onToggleRowDeleteControls/);
  assert.match(viewTabsSource, /onAddRow/);
  assert.match(viewTabsSource, /onManualSave/);
  assert.match(viewTabsSource, /onSaveDocumentRoot/);
  assert.match(viewTabsSource, /onRefreshDocumentIndex/);
  assert.match(viewTabsSource, /manualSaveDirty: boolean;/);
  assert.match(viewTabsSource, /hasActiveFilters/);
  assert.doesNotMatch(viewTabsSource, /rowDeleteControlsVisible/);
  assert.match(viewTabsSource, /aria-pressed=\{filterBarVisible\}/);
  assert.match(viewTabsSource, /aria-pressed=\{tableTextEditMode\}/);
  assert.match(viewTabsSource, /aria-expanded=\{settingsOpen\}/);
  assert.match(viewTabsSource, /view-tabs-filter-toggle/);
  assert.match(viewTabsSource, /view-tabs-table-edit-toggle/);
  assert.match(viewTabsSource, /hasActiveFilters \? "has-filters" : ""/);
  assert.match(viewTabsSource, /manualSaveDirty \? "has-unsaved" : ""/);
  assert.match(viewTabsSource, /filterBarVisible \? "visible" : ""/);
  assert.match(viewTabsSource, /view-tabs-settings-toggle/);
  assert.match(viewTabsSource, /settingsOpen \? "active" : ""/);
  assert.match(viewTabsSource, /table-settings-popover-shell/);
  assert.match(viewTabsSource, /<TableSettingsPopover/);
  assert.match(viewTabsSource, /readSharedViewIconComponent/);
  assert.match(viewTabsSource, /sharedViewIconGroups/);
  assert.match(viewTabsSource, /favoriteIconIds: SharedViewIconId\[\];/);
  assert.match(viewTabsSource, /favoritesEnabled: boolean;/);
  assert.match(viewTabsSource, /onToggleFavoriteIcon/);
  assert.match(viewTabsSource, /sharedViewRecentIconStorageKey/);
  assert.match(viewTabsSource, /view-tab-menu-header/);
  assert.match(viewTabsSource, /view-tab-menu-icon-trigger/);
  assert.match(viewTabsSource, /view-tab-menu-title-input/);
  assert.match(viewTabsSource, /view-group-menu-header/);
  assert.match(viewTabsSource, /view-tab-icon-picker-content/);
  assert.match(viewTabsSource, /view-tab-icon-picker-search/);
  assert.doesNotMatch(viewTabsSource, /view-tab-icon-picker-default/);
  assert.match(viewTabsSource, /view-tab-icon-picker-tabs/);
  assert.match(viewTabsSource, /view-tab-icon-picker-empty/);
  assert.match(viewTabsSource, /iconPickerSearchQuery/);
  assert.match(viewTabsSource, /iconPickerGlobalSearchEnabled/);
  assert.match(viewTabsSource, /iconPackOptionsOpen/);
  assert.match(viewTabsSource, /view-tab-icon-pack-options/);
  assert.match(viewTabsSource, /view-tab-icon-picker-options-trigger/);
  assert.match(viewTabsSource, /需先加载/);
  assert.match(viewTabsSource, /readSharedViewIconComponent\(iconId\) \?\? sharedViewFallbackIcon/);
  assert.match(viewTabsSource, /renderSharedViewIcon\(dragGhost\.icon \?\? sharedViewDefaultIconId, 17\)/);
  assert.match(viewTabsSource, /setIconPickerGlobalSearchEnabled\(false\)/);
  assert.match(viewTabsSource, /view-tab-icon-picker-search-scope/);
  assert.match(viewTabsSource, /recentIconIds/);
  assert.match(viewTabsSource, /favorites/);
  assert.match(viewTabsSource, /onInteractOutside/);
  assert.match(viewTabsSource, /data-view-icon=/);
  assert.match(viewTabsSource, /onUpdateViewIcon/);
  assert.doesNotMatch(viewTabsSource, /<icons\.borderAll size=\{17\} \/>/);
  assert.doesNotMatch(viewTabsSource, /sharedViewIconOptions/);
  assert.doesNotMatch(viewTabsSource, /view-tab-icon-option-list/);
  assert.doesNotMatch(viewTabsSource, /view-tab-icon-option/);
  assert.doesNotMatch(viewTabsSource, /团队共享视图/);
  assert.doesNotMatch(viewTabsSource, /<span>重命名<\/span>/);
  assert.match(viewTabsSource, /<icons\.addField size=\{18\} \/>/);
  assert.match(viewTabsSource, /<icons\.save size=\{18\} \/>/);
  assert.match(viewTabsSource, /<icons\.document size=\{18\} \/>/);
  assert.match(viewTabsSource, /<icons\.edit size=\{18\} \/>/);
  assert.match(viewTabsSource, /className="view-tab-action view-tabs-add-row primary"/);
  assert.match(viewTabsSource, /"view-tab-action view-tabs-manual-save",/);
  assert.match(viewTabsSource, /<span>新建<\/span>/);
  assert.match(viewTabsSource, /<span>保存<\/span>/);
  assert.match(viewTabsSource, /<span>编辑<\/span>/);
  assert.match(viewTabsSource, /<span>文档<\/span>/);
  assert.doesNotMatch(viewTabsSource, /<span>调整<\/span>/);
  assert.doesNotMatch(viewTabsSource, /<span>配置<\/span>/);
  assert.doesNotMatch(viewTabsSource, /view-tabs-search/);
  assert.doesNotMatch(viewTabsSource, /onSaveForEveryone/);
  assert.doesNotMatch(viewTabsSource, /onResetView/);
  assert.match(viewTabsSource, /创建视图副本/);
  assert.match(viewTabsSource, /拷贝视图链接/);
  assert.match(viewTabsSource, /view-tabs-top-level/);
  assert.match(viewTabsSource, /view-tabs-group-row/);
  assert.match(viewTabsSource, /group-tab-search/);
  assert.match(viewTabsSource, /view-tabs-group-tabs/);
  assert.match(viewTabsSource, /筛选当前组标签/);
  assert.match(stylesSource, /\.view-tabs-group-row\s*\{[\s\S]*padding-top:\s*8px;/);
  assert.match(stylesSource, /\.view-tabs-group-row\.has-horizontal-scroll\s*\{[\s\S]*align-items:\s*end;[\s\S]*min-height:\s*40px;[\s\S]*padding-bottom:\s*0;[\s\S]*padding-top:\s*6px;/);
  assert.match(stylesSource, /\.view-tabs-group-tabs::-webkit-scrollbar\s*\{[\s\S]*height:\s*14px;/);
  assert.match(stylesSource, /\.group-tab-search\s*\{[\s\S]*align-self:\s*center;/);
  assert.match(viewTabsSource, /document\.querySelector<HTMLInputElement>\("\.search-box input"\)/);
  assert.match(viewTabsSource, /topLevelItems\.map/);
  assert.match(viewTabsSource, /filteredGroupViews\.map/);
  assert.match(viewTabsSource, /view-tab-create-top-level/);
  assert.match(viewTabsSource, /view-tab-create-in-group/);
  assert.match(viewTabsSource, /创建视图组/);
  assert.match(viewTabsSource, /onCreateTopLevelView/);
  assert.match(viewTabsSource, /onCreateViewGroup/);
  assert.match(viewTabsSource, /onCreateViewInGroup/);
  assert.match(viewTabsSource, /onRenameGroup/);
  assert.match(viewTabsSource, /onDuplicateGroup/);
  assert.match(viewTabsSource, /onDeleteGroup/);
  assert.match(viewTabsSource, /删除组/);
  assert.match(viewTabsSource, /在组内创建视图/);
  assert.match(viewTabsSource, /复制组/);
  assert.doesNotMatch(viewTabsSource, /className="search-box"/);

  assert.match(toolbarSource, /<ExpandableSearch className="search-box"/);
  assert.match(toolbarSource, /placeholder="搜索当前表格"/);
  assert.match(toolbarSource, /onRestartServer: \(\) => void;/);
  assert.match(toolbarSource, /aria-label="重启服务"/);
  assert.match(toolbarSource, /title="重启服务"/);
  assert.match(toolbarSource, /重启中\.\.\./);
  assert.match(toolbarSource, /<icons\.refresh size=\{16\} \/>/);
  assert.match(toolbarSource, /className=\{snapshot\.restarting \? "ghost-button toolbar-restart-button" : "ghost-button icon-button toolbar-restart-button"\}/);
  assert.match(toolbarSource, /<icons\.reset size=\{16\} \/>/);
  assert.match(appSource, /onQueryChange=\{handleToolbarQueryChange\}/);
  assert.match(appSource, /updatePageContextQuery\(window\.localStorage, activeProjectId,/);
  assert.doesNotMatch(appSource, /onQueryChange=\{\(value\) => updateActiveViewDraft\(\{ query: value \}\)\}/);
  assert.match(appSource, /const \[restarting, setRestarting\] = useState\(false\);/);
  assert.match(appSource, /async function handleRestartServer\(\)/);
  assert.match(appSource, /await shutdownServer\(\);[\s\S]*await reopenEditor\(bridgePortRef\.current\);/);
  const expandableSearchSource = await readFile(new URL("../src/components/ExpandableSearch.tsx", import.meta.url), "utf8");
  assert.match(expandableSearchSource, /className="expandable-search-clear"/);
  assert.match(expandableSearchSource, /aria-label="清空搜索"/);
  assert.match(expandableSearchSource, /<icons\.close size=\{16\} \/>/);
  assert.match(toolbarSource, /toolbar-profile-picker/);
  assert.match(toolbarSource, /toolbar-hidden-fields/);
  assert.match(toolbarSource, /sharedViewPublishVisible: boolean/);
  assert.match(toolbarSource, /sharedViewPublishEnabled: boolean/);
  assert.match(toolbarSource, /sharedViewPublishTooltip: string/);
  assert.match(toolbarSource, /toolbar-search-actions/);
  assert.match(toolbarSource, /onSaveSharedViewPublish: \(\) => void;/);
  assert.match(toolbarSource, /保存团队共享视图/);
  assert.match(toolbarSource, /const showHourglassIcon = snapshot\.autosaveState === "pending" \|\| snapshot\.autosaveState === "saving";/);
  assert.match(toolbarSource, /const AutosaveIcon = showHourglassIcon \? icons\.hourglassEmpty : icons\.dirty;/);
  assert.match(toolbarSource, /const autosaveIconClassName = snapshot\.autosaveState === "saving" \? "toolbar-status-icon spinning" : "toolbar-status-icon";/);
  assert.match(toolbarSource, /<AutosaveIcon size=\{14\} className=\{autosaveIconClassName\} \/>/);
  assert.match(toolbarSource, /<div className="toolbar-search-actions">/);

  assert.match(filterBarSource, /onResetView/);
  assert.match(filterBarSource, /const showSharedViewActions = !commandSaving && \(dirty \|\| viewOrderDirty\);/);
  assert.match(filterBarSource, /view-filter-actions/);
  assert.doesNotMatch(filterBarSource, /onSaveForEveryone/);
  assert.doesNotMatch(filterBarSource, /为所有人保存/);
  assert.match(filterBarSource, /重置/);
  assert.match(appSource, /onSaveSharedViewPublish=\{\(\) => void handleSaveViewForEveryone\(\)\}/);
  assert.match(stylesSource, /\.toolbar-search-actions\s*\{[\s\S]*min-width:/);
  assert.match(stylesSource, /\.toolbar-search-actions\s*\{[\s\S]*display:\s*flex;/);
  assert.match(stylesSource, /\.toolbar-search-actions\s*\{[\s\S]*width:/);
});

test("shared draft persistence uses dedicated helpers and visible error handling", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /function updateSharedViewDraftAndPersist\(/);
  assert.match(appSource, /function replaceSharedViewDraftStateAndPersist\(/);
  assert.match(appSource, /void commitProfileSave\(selectedViewProfileNameRef\.current!, selectedViewProfileRef\.current\)\.catch/);
  assert.match(appSource, /structureDrafts:\s*Object\.fromEntries/);
});

test("Toolbar settings expose shared view collaboration mode controls", async () => {
  const toolbarSource = await readFile(new URL("../src/components/Toolbar.tsx", import.meta.url), "utf8");
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(toolbarSource, /协作模式/);
  assert.match(toolbarSource, /个人模式/);
  assert.match(toolbarSource, /团队模式/);
  assert.match(toolbarSource, /onChangeSharedViewCollaborationMode/);
  assert.match(appSource, /sharedViewCollaborationMode/);
});

test("App gates personal mode behind named profiles and publishes drafts before mode switch", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /publishCurrentSharedDraftsForModeSwitch/);
  assert.match(appSource, /selectedViewProfileName \? .* : "team"/s);
  assert.match(appSource, /需先选择或创建命名视图配置/);
});

test("personal mode routes shared view content edits through serialized direct save helpers", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /enqueueSharedViewDirectSave/);
  assert.match(appSource, /if \(isPersonalSharedViewMode\)[\s\S]*updateSharedViewConfig/);
});

test("personal mode reset clears pending direct-save retry state instead of leaving retry affordances behind", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const resetSharedViewSection = appSource.slice(
    appSource.indexOf("function handleResetSharedViewDraft()"),
    appSource.indexOf("async function handleCreateTopLevelSharedView()"),
  );

  assert.match(resetSharedViewSection, /setSharedViewDirectSavePending\(false\)/);
  assert.match(resetSharedViewSection, /sharedViewDirectSaveRetryRef\.current = null/);
});

test("shared view icon metadata exposes pack groups, base pack, and picker storage constants", async () => {
  const iconsSource = await readFile(new URL("../src/components/icons.ts", import.meta.url), "utf8");
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");
  const iconPickerSource = await readFile(new URL("../src/components/SharedViewIconPicker.tsx", import.meta.url), "utf8");
  const clientSource = await readFile(new URL("../src/api/client.ts", import.meta.url), "utf8");

  assert.match(iconsSource, /sharedViewIconRegistry/);
  assert.match(iconsSource, /sharedViewIconGroups/);
  assert.match(iconsSource, /sharedViewIconSearchAliases/);
  assert.match(iconsSource, /sharedViewBaseIconIds/);
  assert.match(iconsSource, /loadSharedViewIconPack/);
  assert.match(iconsSource, /loadSharedViewIconManifest/);
  assert.match(iconsSource, /unloadSharedViewIconPack/);
  assert.match(iconsSource, /sharedViewLoadedIconPacksStorageKey/);
  assert.match(iconsSource, /hydratePersistedSharedViewIconPacks/);
  assert.match(iconsSource, /persistLoadedSharedViewIconPackIds/);
  assert.match(iconsSource, /resolveGeneratedPackIdFromIconId/);
  assert.match(iconsSource, /readSharedViewIconIdsForPack/);
  assert.match(iconsSource, /isSharedViewIconPackLoaded/);
  assert.match(iconsSource, /new Set<SharedViewIconPackId>\(\["base"\]\)/);
  assert.match(iconsSource, /sharedViewFavoriteOutlineIcon/);
  assert.match(iconsSource, /sharedViewFavoriteFilledIcon/);
  assert.match(iconsSource, /sharedViewRecentIconStorageKey/);
  assert.match(iconsSource, /sharedViewDefaultIconId/);
  assert.match(iconsSource, /label:\s*"收藏"/);
  assert.match(iconsSource, /label:\s*"Micro S"/);
  assert.match(iconsSource, /label:\s*"Core S"/);
  assert.match(iconsSource, /label:\s*"Tabler S"/);
  assert.match(iconsSource, /label:\s*"Micro L"/);
  assert.match(iconsSource, /label:\s*"Tabler L"/);
  assert.match(iconsSource, /label:\s*"Legacy"/);
  assert.match(iconsSource, /id:\s*"favorites"/);
  assert.match(iconsSource, /id:\s*"micro-solid"/);
  assert.match(iconsSource, /id:\s*"core-solid"/);
  assert.match(iconsSource, /id:\s*"tabler-filled"/);
  assert.match(iconsSource, /id:\s*"micro-line"/);
  assert.match(iconsSource, /id:\s*"tabler-outline"/);
  assert.match(iconsSource, /id:\s*"legacy"/);
  assert.match(iconsSource, /tabler-svg/);
  assert.match(iconsSource, /loadSharedViewIconPackSvgTextMap/);
  assert.match(iconsSource, /\/api\/shared-view-icon-pack\?packId=/);
  assert.match(iconsSource, /\/api\/shared-view-icon-pack-manifest\?packId=/);
  assert.match(iconsSource, /tabler s/);
  assert.match(iconsSource, /tabler l/);
  assert.match(iconsSource, /core-solid/);
  assert.match(iconsSource, /core s/);
  assert.match(viewTabsSource, /<SharedViewIconPicker/);
  assert.match(iconPickerSource, /resolveManagedPackSummary/);
  assert.match(iconPickerSource, /当前配置正在使用，暂不可卸载/);
  assert.match(iconPickerSource, /未加载，加载后才会浏览和搜索该图标包/);
  assert.match(iconPickerSource, /activePackLabel\} 未加载/);
  assert.match(iconPickerSource, /加载 \{activePackLabel\}/);
  assert.doesNotMatch(iconPickerSource, /兼容池已加载，可继续浏览旧图标/);
  assert.match(iconPickerSource, /view-tab-icon-pack-detail/);

  assert.match(clientSource, /export type SharedViewIconId =/);
  assert.match(clientSource, /favoriteSharedViewIconIds\?: SharedViewIconId\[\];/);
  assert.match(clientSource, /const keepalive =/);
  assert.match(clientSource, /TextEncoder/);
  assert.match(clientSource, /byteLength <= 60_000/);
  assert.match(clientSource, /export async function saveSharedViews[\s\S]*keepalive/);
  assert.doesNotMatch(clientSource, /export async function saveViewProfile[\s\S]*keepalive/);
  assert.match(clientSource, /"borderAll"/);
  assert.match(clientSource, /"home"/);
  assert.match(clientSource, /"gamepad"/);
  assert.match(clientSource, /"shield"/);
  assert.match(clientSource, /"trophy"/);
  assert.match(clientSource, /TablerSharedViewIconId/);
  assert.match(clientSource, /generated\/tabler-shared-view-icons/);
  const normalizeSource = await readFile(new URL("../src/view/shared-view-normalize.mjs", import.meta.url), "utf8");
  assert.match(normalizeSource, /isGeneratedSharedViewIconId/);
  assert.match(normalizeSource, /iconId\.startsWith\("tablerFilled"\)/);
  assert.match(normalizeSource, /iconId\.startsWith\("streamlineCoreSolid"\)/);
  assert.match(clientSource, /StreamlineSharedViewIconId/);
  assert.match(clientSource, /generated\/streamline-shared-view-icons/);
});

test("ViewTabs header editing no longer depends on renaming mode toggles", async () => {
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");

  assert.match(viewTabsSource, /openMenuViewId/);
  assert.match(viewTabsSource, /iconPickerOpenForViewId/);
  assert.match(viewTabsSource, /setRenameDraftByViewId/);
  assert.match(viewTabsSource, /setGroupRenameDraftByGroupId/);
  assert.match(viewTabsSource, /if \(event.key === "Escape"\)/);
  assert.match(viewTabsSource, /onBlur=/);
  assert.doesNotMatch(viewTabsSource, /renamingViewId/);
  assert.doesNotMatch(viewTabsSource, /renamingGroupId/);
});

test("ViewTabs clears drag click suppression on the next pointerdown instead of using a timeout window", async () => {
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");

  assert.match(viewTabsSource, /if \(suppressClickRef\.current && !pointerDragRef\.current\) \{\s*suppressClickRef\.current = false;\s*\}/);
  assert.match(viewTabsSource, /function clearDragState\(didDrag = false\)/);
  assert.match(viewTabsSource, /if \(!didDrag\) suppressClickRef\.current = false;/);
  assert.doesNotMatch(viewTabsSource, /suppressClickResetTimerRef/);
  assert.doesNotMatch(viewTabsSource, /setTimeout\(\(\) => \{\s*suppressClickRef\.current = false;/);
});

test("ViewFilterBar uses anchored Popover filter chips instead of manual timeout suppression", async () => {
  const viewFilterBarSource = await readFile(new URL("../src/components/ViewFilterBar.tsx", import.meta.url), "utf8");

  assert.match(viewFilterBarSource, /<Popover\.Root\s+key=\{rule\.id\}\s+open=\{openRuleId === rule\.id\}/);
  assert.match(viewFilterBarSource, /<Popover\.Trigger asChild>/);
  assert.match(viewFilterBarSource, /<Popover\.Content[\s\S]*className="menu-content filter-popover-content filter-popover-inline"/);
  assert.doesNotMatch(viewFilterBarSource, /createPortal\(/);
  assert.doesNotMatch(viewFilterBarSource, /suppressCloseRuleIdRef/);
  assert.doesNotMatch(viewFilterBarSource, /setTimeout\(/);
});

test("DataTable no longer renders the bottom New row button", async () => {
  const tableSource = await readFile(new URL("../src/table/DataTable.tsx", import.meta.url), "utf8");
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.match(tableSource, /onAddRow: \(\) => void;/);
  assert.doesNotMatch(tableSource, /New row/);
  assert.doesNotMatch(tableSource, /className="new-row-button"/);
  assert.match(stylesSource, /\.table-shell\s*\{[\s\S]*grid-template-rows:\s*minmax\(0, 1fr\);/);
  assert.doesNotMatch(stylesSource, /\.table-shell\s*\{[\s\S]*grid-template-rows:\s*minmax\(0, 1fr\)\s+40px;/);
});

test("App routes resolved shared view structure into ViewTabs snapshot and page context grouping", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const viewTabsSource = await readFile(new URL("../src/components/ViewTabs.tsx", import.meta.url), "utf8");
  const iconPickerSource = await readFile(new URL("../src/components/SharedViewIconPicker.tsx", import.meta.url), "utf8");

  assert.match(appSource, /resolveSharedViewStructure/);
  assert.match(appSource, /const resolvedCollectionViews = useMemo/);
  assert.match(appSource, /topLevelItems: resolvedCollectionViews\.topLevelItems,/);
  assert.match(appSource, /onAddRow=\{handleAddRow\}/);
  assert.match(appSource, /onManualSave=\{\(\) => void persistChanges\(\)\}/);
  assert.match(appSource, /manualSaveDirty: toolbarDirty,/);
  assert.match(appSource, /expandedGroupId: resolvedCollectionViews\.expandedGroupId,/);
  assert.match(appSource, /activeGroupId: resolvedCollectionViews\.activeGroupId,/);
  assert.match(appSource, /updatePageContextViewGrouping/);
  assert.match(appSource, /lastActiveViewIdByGroupId:/);
  assert.match(appSource, /onCreateTopLevelView=\{handleCreateTopLevelSharedView\}/);
  assert.match(appSource, /onCreateViewGroup=\{handleCreateSharedViewGroup\}/);
  assert.match(appSource, /onCreateViewInGroup=\{handleCreateSharedViewInGroup\}/);
  assert.match(appSource, /onRenameGroup=\{handleRenameSharedViewGroup\}/);
  assert.match(appSource, /onDuplicateGroup=\{handleDuplicateSharedViewGroup\}/);
  assert.match(appSource, /onDeleteGroup=\{handleDeleteSharedViewGroup\}/);
  assert.match(appSource, /onUpdateViewIcon=\{handleUpdateSharedViewIcon\}/);
  assert.match(appSource, /collectProtectedSharedViewIconPackIds/);
  assert.match(appSource, /protectedIconPackIds=\{protectedSharedViewIconPackIds\}/);

  assert.match(viewTabsSource, /topLevelItems:/);
  assert.match(viewTabsSource, /expandedGroupId:/);
  assert.match(viewTabsSource, /activeGroupId:/);
  assert.match(viewTabsSource, /<SharedViewIconPicker/);
  assert.match(iconPickerSource, /missingProtectedPackIds/);
  assert.match(iconPickerSource, /loadSharedViewIconPack\(packId as SharedViewIconPackId\)/);
  assert.match(iconPickerSource, /await hydratePersistedSharedViewIconPacks\(\)/);
});

test("dependency reads follow lookup inputs, not every table render or projection", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const scope = appSource.slice(appSource.indexOf("const dependencyLoadContext ="), appSource.indexOf("const dependencyLoadContextRef ="));
  assert.match(scope, /dependencyRevision/);
  assert.doesNotMatch(scope, /tableRevision/);
  assert.match(appSource, /if \(refreshLookups\) bumpDependencyRevision/);
  assert.match(appSource, /edit, invalidatesLookups\(fieldName, liveRow\)/);
  assert.doesNotMatch(appSource, /className="dependency-load-status"/);
});

test("normalizeUserViewProfile keeps structure draft group icons", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /item\.kind === "group"[\s\S]*item\.icon \? \{ icon: item\.icon \} : \{\}/);
});

test("favorite icon profile updates retain the favorites array and save immediately", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");

  assert.match(appSource, /favoriteSharedViewIconIds:\s*\[\.\.\.\(current\.favoriteSharedViewIconIds \?\? \[\]\)\]/);
  assert.match(appSource, /const nextProfile = mutateSelectedViewProfile\(\(draft\) => \{/);
  assert.match(appSource, /void commitProfileSave\(selectedViewProfileNameRef\.current!, nextProfile\);/);
});

test("row action handle permanently replaces the legacy delete control toggle", async () => {
  const appSource = await readFile(new URL("../src/App.tsx", import.meta.url), "utf8");
  const dataTableSource = await readFile(new URL("../src/table/DataTable.tsx", import.meta.url), "utf8");
  const settingsSource = await readFile(new URL("../src/components/TableSettingsPopover.tsx", import.meta.url), "utf8");
  const stylesSource = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");

  assert.doesNotMatch(appSource, /rowDeleteControlsVisible|onToggleRowDeleteControls|showRowDeleteControls/);
  assert.match(appSource, /onSaveDocumentRoot=\{handleSaveDocumentRoot\}/);
  assert.match(appSource, /onRefreshDocumentIndex=\{handleRefreshDocumentIndex\}/);
  assert.match(appSource, /documentConfiguredFields: configuredDocumentFields,/);
  assert.match(appSource, /onConfigureDocument=\{handleConfigureDocument\}/);
  assert.match(appSource, /onClearDocument=\{handleClearDocument\}/);
  assert.match(dataTableSource, /data-row-action-handle=\{rowId\}/);
  assert.match(dataTableSource, /<icons\.dragHandle size=\{16\} \/>/);
  assert.match(dataTableSource, /<span>复制条目<\/span>/);
  assert.match(dataTableSource, /<span>删除条目<\/span>/);
  assert.match(dataTableSource, /runtimeActionRef\.current\.onDuplicateRow/);
  assert.match(dataTableSource, /runtimeActionRef\.current\.onDeleteRow/);
  assert.doesNotMatch(dataTableSource, /showRowDeleteControls|row-delete-hidden/);
  assert.doesNotMatch(settingsSource, /显示行删除控件|rowDeleteControlsVisible|onToggleRowDeleteControls/);
  assert.doesNotMatch(stylesSource, /row-delete-hidden|view-tabs-row-delete-toggle/);
});
