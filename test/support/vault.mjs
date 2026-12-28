/** @param {string} path */
function key(path) {
  return String(path ?? "")
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "")
    .replace(/^\/+|\/+$/g, "");
}

/** @param {string} path */
function withMarkdown(path) {
  return `${key(path)}.md`;
}

/**
 * @param {Record<string, string>} [initial]
 */
export function makeVault(initial = {}) {
  /** @type {Map<string, string>} */
  const files = new Map();
  for (const [path, text] of Object.entries(initial)) files.set(key(path), text);
  /** @type {Map<string, Function[]>} */
  const listeners = new Map();

  const vault = {
    on(event, callback) {
      const list = listeners.get(event) ?? [];
      list.push(callback);
      listeners.set(event, list);
      return { event, off() {} };
    },
    emit(event) {
      for (const callback of listeners.get(event) ?? []) callback();
    },
    getName: () => "Vault",
    getNotes() {
      return [...files.keys()].sort().map((path) => ({
        path: withMarkdown(path),
        name: path.slice(path.lastIndexOf("/") + 1),
        tags: [],
        words: 0,
        modified: null,
      }));
    },
    read(path) {
      const text = files.get(key(path));
      if (text == null) throw new Error(`No note at ${path}`);
      return text;
    },
    exists(path) {
      return files.has(key(path));
    },
    create(path, text = "") {
      const name = key(path);
      if (files.has(name)) throw new Error(`${name} already exists`);
      files.set(name, text);
      vault.emit("change");
      return withMarkdown(name);
    },
    modify(path, text) {
      const name = key(path);
      if (!files.has(name)) throw new Error(`No note at ${path}`);
      files.set(name, text);
      vault.emit("change");
    },
    text(path) {
      return files.get(key(path));
    },
  };
  return vault;
}

/** @param {ReturnType<typeof makeVault>} vault */
export function makeWorkspace(vault) {
  /** @type {{ path: string, name: string, text: string, line: number, mode: "editing" } | null} */
  let active = null;
  /** @type {Map<string, Function[]>} */
  const listeners = new Map();
  const editor = {
    getValue: () => active?.text ?? "",
    setValue(text) {
      if (!active) return;
      active = { ...active, text };
      vault.modify(active.path, text);
    },
  };

  return {
    on(event, callback) {
      const list = listeners.get(event) ?? [];
      list.push(callback);
      listeners.set(event, list);
      return { event, off() {} };
    },
    getActiveNote: () => active,
    getActiveEditor: () => (active ? editor : null),
    openNote(path) {
      const text = vault.read(path);
      const name = key(path).split("/").pop() ?? "";
      active = { path: withMarkdown(path), name, text, line: 0, mode: "editing" };
      for (const callback of listeners.get("file-open") ?? []) callback(active);
    },
    opened: () => active?.path ?? null,
  };
}
