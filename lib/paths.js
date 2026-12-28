// Vault paths. Notia notes are `.md` files; the API accepts the path with or
// without that suffix.

/** @param {unknown} path */
export function noteKey(path) {
  return String(path ?? "")
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "")
    .replace(/^\/+|\/+$/g, "");
}

/** @param {unknown} path */
export function withMarkdown(path) {
  const key = noteKey(path);
  return key ? `${key}.md` : "";
}

/** @param {unknown} path */
export function isMarkdownPath(path) {
  return /\.md$/i.test(String(path ?? ""));
}

/** @param {unknown} path */
export function parentFolder(path) {
  const stem = noteKey(path);
  const slash = stem.lastIndexOf("/");
  return slash === -1 ? "" : stem.slice(0, slash);
}

/** @param {unknown} path */
export function fileStem(path) {
  const stem = noteKey(path);
  const slash = stem.lastIndexOf("/");
  return slash === -1 ? stem : stem.slice(slash + 1);
}

/** @param {...unknown} parts */
export function joinPath(...parts) {
  /** @type {string[]} */
  const cleaned = [];
  for (const part of parts) {
    const text = String(part ?? "")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "");
    if (!text) continue;
    for (const piece of text.split("/")) {
      if (!piece || piece === "." || piece === "..") continue;
      cleaned.push(piece);
    }
  }
  return cleaned.join("/");
}

/** @param {unknown} path @param {unknown} folder */
export function isInFolder(path, folder) {
  const stem = noteKey(path);
  const dir = noteKey(folder);
  if (!dir) return !stem.includes("/");
  return stem === dir || stem.startsWith(`${dir}/`);
}

/** @param {unknown} value @returns {string | null} */
export function cleanFolder(value) {
  const raw = String(value ?? "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  if (!raw) return "";
  const parts = raw.split("/");
  const unsafe = parts.some(
    (part) =>
      !part ||
      part === "." ||
      part === ".." ||
      part.startsWith(".") ||
      /[:"*?<>|\u0000-\u001f]/.test(part),
  );
  return unsafe ? null : parts.join("/");
}

/** @param {unknown} value */
export function cleanTitle(value) {
  const title = String(value ?? "")
    .replace(/\\/g, "/")
    .replace(/\.md$/i, "")
    .split("/")
    .pop()
    ?.replace(/[:"*?<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/g, "");
  return title || "Untitled";
}

/**
 * @param {string} folder
 * @param {string} title
 * @param {(path: string) => boolean} exists
 */
export function availablePath(folder, title, exists) {
  const stem = cleanTitle(title);
  const base = joinPath(folder, stem);
  if (!exists(base) && !exists(withMarkdown(base))) return withMarkdown(base);
  for (let n = 2; n < 1000; n += 1) {
    const candidate = joinPath(folder, `${stem} ${n}`);
    if (!exists(candidate) && !exists(withMarkdown(candidate))) return withMarkdown(candidate);
  }
  return withMarkdown(joinPath(folder, `${stem} ${Date.now()}`));
}

/** @param {unknown} a @param {unknown} b */
export function sameNote(a, b) {
  return noteKey(a).toLowerCase() === noteKey(b).toLowerCase();
}
