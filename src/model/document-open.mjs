import {updateFingerprintCache} from "../path-migration.mjs";

export function yieldToBrowser() {
  return globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
}

// A newly parsed document is private until the baseline is complete. Never
// chunk a live draft: its rows could change between slices.
export async function prepareSavedRoot(root, signal, pause = yieldToBrowser) {
  signal.throwIfAborted();
  if (!root || typeof root !== "object") return root;
  const batch = 128;
  const large = value => Array.isArray(value) && value.length > batch;
  const keys = Array.isArray(root) ? [] : Object.keys(root);
  if (!large(root) && keys.length <= batch && !keys.some(k => large(root[k]))) return structuredClone(root);
  const resume = async () => {
    await pause();
    signal.throwIfAborted();
  };
  await resume();
  let start = performance.now();
  async function copyRows(rows) {
    const result = [];
    for (let i=0; i<rows.length; i+=batch) {
      result.push(...structuredClone(rows.slice(i,i+batch)));
      if (performance.now()-start >= 5) {
        await resume();
        start = performance.now();
      }
    }
    return result;
  }
  if (Array.isArray(root)) return copyRows(root);
  // Object maps and ordinary multi-collection documents are both JSON objects.
  const copy = {...root};
  for (const key of keys) {
    copy[key] = large(root[key]) ? await copyRows(root[key]) : structuredClone(root[key]);
    if (performance.now()-start >= 5) {
      await resume();
      start = performance.now();
    }
  }
  return copy;
}

function schemaSignature(root) {
  if (Array.isArray(root)) {
    const first = root.find(row => row && typeof row === "object" && !Array.isArray(row));
    return "json:array:" + Object.keys(first ?? {}).sort().join(",");
  }
  if (root && typeof root === "object") return "json:object:" + Object.keys(root).sort().join(",");
  return "json:" + typeof root;
}

async function fingerprint(file, model, signal) {
  const large = file.size >= 1024 * 1024;
  if (large) await yieldToBrowser();
  signal.throwIfAborted();
  const text = JSON.stringify(model.root ?? null);
  if (large) await yieldToBrowser();
  signal.throwIfAborted();
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  signal.throwIfAborted();
  const name = file.path.split("/").at(-1);
  const dot = name.lastIndexOf(".");
  return {
    path: file.path, dataSourceId: file.dataSourceId ?? "default",
    size: file.size, modifiedAt: file.modifiedAt, documentEtag: model.documentEtag,
    extension: dot < 0 ? "" : name.slice(dot),
    contentHash: Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join(""),
    schemaSignature: schemaSignature(model.root),
  };
}

// One instance per project reload. Metadata can skip speculative warming only.
// A migration candidate always needs a fresh content fingerprint.
export function createFingerprintReader(load, saved) {
  const pending = new Map();
  // Retain at most one document budget of completed, read-only lookups.
  // Only warming may consume these. Migration probes must never take them.
  const offered = new Map();
  let bytes = 0;
  function offer(file, model) {
    if (pending.has(file.path) || offered.has(file.path) || !model.documentEtag ||
        !(file.size > 0) || bytes + file.size > 20 * 1024 * 1024) return;
    offered.set(file.path, model);
    bytes += file.size;
  }
  function read(file, signal, lookup = null) {
    signal.throwIfAborted();
    if (!pending.has(file.path)) {
      const job = Promise.resolve(saved(file) ?? lookup ?? load(file,signal))
        .then(model => fingerprint(file,model,signal));
      pending.set(file.path,job);
    }
    return pending.get(file.path);
  }
  async function warm(cache, files, signal) {
    const updated = [], errors = [];
    for (const file of files) {
      signal.throwIfAborted();
      const hit = cache.files?.[file.path];
      if (hit && file.modifiedAt && hit.modifiedAt === file.modifiedAt && hit.size === file.size &&
          hit.fingerprint?.contentHash && hit.fingerprint.schemaSignature && !pending.has(file.path)) {
        const active = saved(file) ?? offered.get(file.path);
        if (!active || (active.documentEtag && active.documentEtag === hit.fingerprint.documentEtag)) continue;
      }
      try {
        updated.push(await read(file,signal,offered.get(file.path)));
      } catch (error) {
        signal.throwIfAborted();
        errors.push({path:file.path,error});
      }
    }
    signal.throwIfAborted();
    const result = updateFingerprintCache(cache,updated,updated);
    // A changed unreadable file must not be matched by its previous content.
    for (const {path} of errors) {
      if (Object.hasOwn(result.value.files,path)) {
        delete result.value.files[path];
        result.changed = true;
      }
    }
    return {...result,errors};
  }
  return {read,warm,offer};
}
