const stores = new Map();
const identities = new Map();

export function emptyPaperAttempt() {
  return { startedAt: 0, finished: false, fields: {}, marks: {} };
}

export function paperSavePanel({ store, node, say, signal, reload }) {
  const panel = node("div", "mock-save-panel");
  const status = node("p", "practice-muted");
  status.setAttribute("role", "status");
  const local = node("button", "btn-secondary", say("Sync this device’s progress", "同步此设备的答卷"));
  const account = node("button", "btn-secondary", say("Use account progress", "使用账号中的答卷"));
  local.type = account.type = "button";
  panel.append(status, local, account);
  store.watch((state) => {
    status.textContent = {
      saved: say("Progress saved to your account.", "进度已保存到账号。"),
      saving: say("Saving progress…", "正在保存进度…"),
      local: say("Progress is saved on this device.", "进度保存在此设备。"),
      conflict: say("Your account has a different saved attempt. Choose which progress to keep.", "此设备与账号中的答卷不同。请选择要保留的答卷。"),
      unsaved: say("This device could not save your progress.", "此设备无法保存进度。"),
    }[state];
    panel.hidden = !store.attempt.startedAt && !store.previous && !["saving", "conflict", "unsaved"].includes(state);
    local.hidden = account.hidden = state !== "conflict";
  }, signal);
  local.addEventListener("click", () => store.keepDevice());
  account.addEventListener("click", () => { store.useAccount(); reload(); });
  return panel;
}

function readStored(storage, key) {
  try { return JSON.parse(storage.getItem(key)); } catch { return null; }
}

function writeStored(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function sameSnapshot(left, right) {
  return JSON.stringify(left.attempt) === JSON.stringify(right.attempt)
    && JSON.stringify(left.previous) === JSON.stringify(right.previous);
}

async function identify(token) {
  if (!identities.has(token)) {
    identities.set(token, (async () => {
      const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const digest = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const key = `expassway.practice.identity.${digest}`;
      const saved = readStored(localStorage, key);
      try {
        const response = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store", signal: AbortSignal.timeout(3500),
        });
        if ([401, 403].includes(response.status)) {
          try { localStorage.removeItem(key); } catch { /* Storage is optional. */ }
          return { id: `session-${digest}`, verified: false };
        }
        if (response.ok) {
          const id = (await response.json()).data?.id;
          if (typeof id === "string" && id) {
            writeStored(localStorage, key, id);
            return { id, verified: true };
          }
        }
      } catch { /* Reuse the identity verified previously on this browser. */ }
      identities.delete(token);
      return saved ? { id: saved, verified: true } : { id: `session-${digest}`, verified: false };
    })());
  }
  return identities.get(token);
}

export async function openPaperAttempt({ subject, paperId, timed, getToken, cloudEnabled, signal }) {
  const token = getToken();
  const identity = token ? await identify(token) : null;
  if (signal.aborted || token !== getToken()) return null;
  const signedIn = identity?.verified === true;
  const storage = signedIn ? localStorage : sessionStorage;
  const prefix = cloudEnabled ? "practice" : "practice-preview";
  const key = `expassway.${prefix}.${subject}.${identity?.id || "guest"}.${paperId}`;
  const currentStore = stores.get(key);
  if (currentStore?.token === token) return currentStore.ready;
  const legacy = !identity && cloudEnabled
    ? readStored(sessionStorage, `expassway.${timed ? "mock" : "topic"}.${paperId}`)
    : null;
  let data = readStored(storage, key) || {
    revision: 0, attempt: legacy || emptyPaperAttempt(), previous: null, pending: false,
  };
  const endpoint = `/api/original-practice/${encodeURIComponent(subject)}/attempts/${encodeURIComponent(paperId)}`;
  const sync = signedIn && cloudEnabled;
  let state = "local";
  let writing = false;
  let timer;
  let conflict = null;
  let listener = null;
  let localSaved = true;
  function publish(next) {
    state = next;
    listener?.(state);
  }
  function persist() {
    localSaved = writeStored(storage, key, data);
  }
  async function request(options = {}) {
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...options.headers },
    });
    const payload = await response.json();
    if (response.status === 409) return { conflict: payload.error.details };
    if (!response.ok || !Number.isInteger(payload.data?.revision)) throw new Error("Attempt sync unavailable.");
    return payload.data;
  }

  function commit(next) {
    data = { ...next, attempt: next.attempt ?? emptyPaperAttempt(), pending: false };
    persist();
  }

  async function flush() {
    clearTimeout(timer);
    if (!sync || writing || conflict || !data.pending || token !== getToken()) return;
    const snapshot = data;
    writing = true;
    publish("saving");
    try {
      const body = JSON.stringify({ revision: snapshot.revision, attempt: snapshot.attempt, previous: snapshot.previous });
      const remote = await request({ method: "PUT", body, keepalive: body.length < 20_000, headers: { "Content-Type": "application/json" } });
      if (remote.conflict && !sameSnapshot(remote.conflict, JSON.parse(body))) {
        conflict = remote.conflict;
        publish("conflict");
        return;
      }
      const revision = (remote.conflict || remote).revision;
      if (data === snapshot) {
        // Retain the same attempt object as the paper's live controls.
        data = { ...snapshot, revision, pending: false };
        persist();
        publish("saved");
      } else {
        data = { ...data, revision };
        persist();
      }
    } catch {
      publish(localSaved ? "local" : "unsaved");
      return;
    } finally {
      writing = false;
    }
    if (data.pending) void flush();
  }

  const store = {
    token,
    flush,
    get attempt() { return data.attempt; },
    get previous() { return data.previous; },
    watch(callback, routeSignal) {
      listener = callback;
      callback(state);
      routeSignal.addEventListener("abort", () => {
        if (listener === callback) listener = null;
        void flush();
      }, { once: true });
    },
    save(attempt, previous = data.previous, { deferSync = false } = {}) {
      if (token !== getToken()) return;
      data = { ...data, attempt, previous, pending: sync };
      persist();
      if (conflict) publish("conflict");
      else if (!sync) publish(localSaved ? "local" : "unsaved");
      else if (!deferSync) {
        publish("saving");
        clearTimeout(timer);
        timer = setTimeout(flush, 550);
      }
    },
    useAccount() {
      if (!conflict) return;
      commit(conflict);
      conflict = null;
      publish("saved");
    },
    keepDevice() {
      if (!conflict) return;
      data = { ...data, revision: conflict.revision };
      conflict = null;
      persist();
      void flush();
    },
    async load() {
      if (!sync) return store;
      try {
        const remote = await request();
        if (!data.pending || sameSnapshot(remote, data)) {
          commit(remote);
          publish("saved");
        } else if (remote.revision === data.revision) {
          void flush();
        } else {
          conflict = remote;
          publish("conflict");
        }
      } catch {
        publish("local");
      }
      return store;
    },
  };
  if (sync) {
    window.addEventListener("online", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") void flush();
    });
  }
  store.ready = store.load();
  stores.set(key, store);
  return store.ready;
}
