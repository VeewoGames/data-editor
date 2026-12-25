import assert from "node:assert/strict";
import test from "node:test";
import {
  loadAutomationSkillCatalog,
  loadProjectCapabilities,
  loadSharedViews,
  runEntryAction,
  saveAutomationBindings,
  saveAutomationProfile,
  saveDocument,
  saveSharedViews,
  saveViewProfile,
  validateAutomationBindings,
} from "../src/api/client.ts";

test("loadProjectCapabilities scopes the capability status request to the selected project", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify({ status: "generic_absent", projectId: "project-a", generation: 0, manifestDigest: null, bindings: { nestedSchemas: [], documentContracts: [], identityPolicies: [] } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const result = await loadProjectCapabilities("project-a");
    assert.equal(calls[0], "/api/project-capabilities?projectId=project-a");
    assert.equal(result.status, "generic_absent");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("entry action client preserves structured protocol-disabled errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: "条目自动化写回协议正在安全升级，当前禁止启动新任务。",
    code: "ENTRY_ACTION_PROTOCOL_DISABLED",
    field: "entryAction",
    details: { protocolMode: "legacy-disabled" },
  }), {
    status: 503,
    headers: { "content-type": "application/json" },
  });

  try {
    await assert.rejects(
      () => runEntryAction({
        projectId: "project-1",
        actionId: "recheck",
        sourcePath: "data/items.json",
        collectionPath: "items",
        rowId: "items:1",
        sourceRowIndex: 1,
      }),
      (error) => {
        assert.equal(error.message, "条目自动化写回协议正在安全升级，当前禁止启动新任务。");
        assert.equal(error.code, "ENTRY_ACTION_PROTOCOL_DISABLED");
        assert.equal(error.status, 503);
        assert.equal(error.field, "entryAction");
        assert.deepEqual(error.details, { protocolMode: "legacy-disabled" });
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("document saves obtain server-matched document-contract tokens", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (String(url).startsWith("/api/document-contracts")) {
      return new Response(JSON.stringify({ projectId: "project-a", documentContracts: [{ contractId: "skills", manifestDigest: "manifest", contractDigest: "contract", version: 1 }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await saveDocument(
      "data/content/skills.json",
      { skill_node_contract_version: 1, skills: [] },
      "project-a",
      '"document-a"',
    );
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "/api/document-contracts?projectId=project-a&path=data%2Fcontent%2Fskills.json");
  assert.equal(calls[1].url, "/api/save");
  const body = JSON.parse(calls[1].options.body);
  assert.equal(body.documentEtag, '"document-a"');
  assert.deepEqual(body.documentContracts, [{ contractId: "skills", manifestDigest: "manifest", contractDigest: "contract", version: 1 }]);
});

test("unprotected document saves carry the empty server-matched contract set", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    if (String(url).startsWith("/api/document-contracts")) return new Response(JSON.stringify({ projectId: "project-a", documentContracts: [] }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await saveDocument("data/content/traits.json", { traits: [] }, "project-a");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 2);
  const body = JSON.parse(calls[1].options.body);
  assert.deepEqual(body.documentContracts, []);
});

test("shared views use versioned configuration saves for small and large UTF-8 payloads", async (t) => {
  const descriptor = { kind: "shared-views", projectId: "views-test" };
  const configuration = { descriptor, resourceKey: "shared-target", serverInstance: "boot",
    version: { exists: true, digest: "initial" }, value: {} };
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    if (url.startsWith("/api/configuration-snapshot?")) return Response.json(configuration);
    if (url === "/api/configuration-begin") return Response.json({ permit: "grant" });
    configuration.value = JSON.parse(options.body).value;
    configuration.version.digest = "updated";
    return Response.json({ ok: true, configuration });
  });

  await loadSharedViews(descriptor.projectId);
  for (const name of ["全部", "大".repeat(21000)]) {
    const value = { collections: { a: { views: [{ id: "v", name }] } } };
    const version = { ...configuration.version };
    await saveSharedViews(value, descriptor.projectId);
    const [begin, save] = calls.slice(-2);
    assert.equal(begin.url, "/api/configuration-begin");
    assert.equal(save.url, "/api/configuration-save");
    const body = JSON.parse(save.options.body);
    assert.deepEqual(body.descriptor, descriptor);
    assert.deepEqual(body.expectedVersion, version);
    assert.equal(body.permit, "grant");
    assert.deepEqual(body.value, value);
    assert.equal("keepalive" in save.options, false);
  }
  assert.equal(calls.length, 5);
  const query = new URL(calls[0].url, "http://localhost").searchParams;
  assert.equal(query.get("kind"), descriptor.kind);
  assert.equal(query.get("projectId"), descriptor.projectId);
});

test("saveViewProfile does not use keepalive for profile autosave requests", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  const configuration = { value: {}, version: { exists: false, digest: null }, resourceKey: 'profile-target', serverInstance: 'boot', descriptor: { kind: 'view-profile', projectId: 'p', name: 'Lans' } };
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    const result = String(url).startsWith('/api/configuration-snapshot?') ? configuration
      : url === '/api/configuration-begin' ? { permit: 'grant' } : { ok: true, configuration };
    return new Response(JSON.stringify(result), { status: 200 });
  };

  try {
    await saveViewProfile("Lans", {
      sidebarWidth: null,
      detailPanelWidth: null,
      detailDocumentPanelOpen: null,
      detailDocumentPanelWidth: null,
      fileOrder: [],
      sidebarTree: { childOrderByParent: {}, expandedNodeIds: [] },
      lastActiveViews: {},
      viewDrafts: {},
      viewOrderDrafts: {},
      viewLayouts: {},
      collections: {},
    });
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 3);
  assert.equal(calls[1].url, "/api/configuration-begin");
  assert.equal(calls[2].url, "/api/configuration-save");
  assert.equal(JSON.parse(calls[2].options.body).permit, 'grant');
  assert.equal("keepalive" in calls[2].options, false);
});

test("saveAutomationProfile posts the profile payload without keepalive", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      async json() {
        return { ok: true };
      },
    };
  };

  try {
    await saveAutomationProfile({
      rules: [
        {
          id: "recheck",
          label: "Recheck",
          icon: "refresh",
          enabled: true,
          targets: [{ file: "data/skills.json", collection: "skills" }],
          payload: { includeRow: true, includeNeighbors: true },
        },
      ],
    }, "project-1");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/automation-profile");
  assert.equal("keepalive" in calls[0].options, false);
});

test("saveAutomationBindings posts the bindings payload", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      async json() {
        return { ok: true };
      },
    };
  };

  try {
    await saveAutomationBindings({
      bindings: {
        recheck: {
          provider: "codex",
          skill: "recheck",
          enabled: true,
        },
      },
    }, "project-1");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/automation-bindings");
  assert.equal("keepalive" in calls[0].options, false);
});

test("validateAutomationBindings posts validateOnly to the bindings endpoint", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      async json() {
        return { ok: true, validated: true };
      },
    };
  };

  try {
    await validateAutomationBindings({
      bindings: {
        recheck: {
          provider: "codex",
          skill: "recheck",
          enabled: true,
        },
      },
    }, "project-1");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/automation-bindings");
  const body = JSON.parse(String(calls[0].options.body));
  assert.equal(body.validateOnly, true);
});

test("loadAutomationSkillCatalog reads the catalog endpoint with projectId", async () => {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({provider:"codex",loadedAt:"2026-07-08T12:00:00.000Z",skills:[]}),{status:200});
  };

  try {
    await loadAutomationSkillCatalog("project-1");
  } finally {
    globalThis.fetch = originalFetch;
  }

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/automation-skill-catalog?projectId=project-1");
});

test("saving automation settings preserves command declarations and AI execution policy", async () => {
  const originalFetch = globalThis.fetch;
  let saved;
  globalThis.fetch = async (_url, options) => {
    saved = JSON.parse(options.body).profile;
    return new Response(JSON.stringify({ok:true}), {status:200, headers:{'content-type':'application/json'}});
  };
  const common = {label:'Action',icon:'refresh',enabled:true,targets:[{file:'data/a.json',collection:'items'}],payload:{includeRow:true,includeNeighbors:false},contractId:'fixture.v1'};
  const rules = [
    {...common,id:'command',execution:{kind:'project-command',resultPolicy:'proposal',allowConcurrentSave:true,command:{path:'tools/generate.mjs',args:['--zh'],readDependencies:['data/stats.json'],timeoutMs:1000}}},
    {...common,id:'ai',execution:{kind:'project-skill',resultPolicy:'proposal',workspaceMode:'project-write',advancedExecution:{preflightId:'check'}},followup:{actionId:'review',on:['no_changes','completed_with_writeback']}},
    {...common,id:'review',execution:{kind:'project-skill',resultPolicy:'proposal',workspaceMode:'snapshot',advancedExecution:{projectInput:{paths:['data/a.json']},preflightId:'check'}}},
  ];
  try {
    await saveAutomationProfile({rules}, 'project-a');
    assert.deepEqual(saved.rules[0].execution, rules[0].execution);
    assert.deepEqual(saved.rules[1].execution, rules[1].execution);
    assert.deepEqual(saved.rules[1].followup, rules[1].followup);
    assert.deepEqual(saved.rules[2].execution, rules[2].execution);
  } finally {globalThis.fetch = originalFetch;}
});

test('non-JSON service outages retain HTTP status for reconnect polling',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response('<html>Unavailable</html>',{status:503,headers:{'content-type':'text/html'}});
 try {await assert.rejects(loadAutomationSkillCatalog('p'),error=>error.status===503);}finally{globalThis.fetch=originalFetch;}
});
