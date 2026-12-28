import { readProperty } from "./frontmatter.js";
import { fileStem, isInFolder, isMarkdownPath, noteKey, sameNote } from "./paths.js";

/**
 * @typedef {{ path: string, name: string, tags: string[], values: Record<string, string> }} Row
 */

/**
 * @param {{ path: string, name: string, tags: string[] }[]} notes
 * @param {import("./schema.js").Schema} schema
 * @param {(path: string) => string} read
 * @returns {Row[]}
 */
export function collectRows(notes, schema, read) {
  /** @type {Row[]} */
  const rows = [];
  for (const note of notes) {
    if (note.path.includes(".") && !isMarkdownPath(note.path)) continue;
    if (!isInFolder(note.path, schema.source)) continue;
    if (sameNote(note.path, schema.path)) continue;
    if (noteKey(note.path) === noteKey(schema.source)) continue;
    let text = "";
    try {
      text = read(note.path);
    } catch {
      continue;
    }
    if (text && /^---\n[\s\S]*?\ndatabase:\s*(true|yes|on|1)\b/i.test(text)) continue;
    /** @type {Record<string, string>} */
    const values = { Name: fileStem(note.path) || String(note.name ?? "").replace(/\.md$/i, "") };
    for (const property of schema.properties) {
      values[property.name] = readProperty(text, property.name, note.tags);
    }
    rows.push({
      path: note.path,
      name: values.Name,
      tags: note.tags ?? [],
      values,
    });
  }
  return rows;
}

/**
 * @param {Row[]} rows
 * @param {import("./schema.js").Filter | null} filter
 */
export function applyFilter(rows, filter) {
  if (!filter?.property) return rows;
  const property = filter.property;
  const needle = String(filter.value ?? "").toLowerCase();
  return rows.filter((row) => {
    const value = String(row.values[property] ?? "");
    const hay = value.toLowerCase();
    switch (filter.op) {
      case "is-not":
        return hay !== needle;
      case "contains":
        return hay.includes(needle);
      case "empty":
        return value.trim() === "";
      case "not-empty":
        return value.trim() !== "";
      case "is":
      default:
        return hay === needle;
    }
  });
}

/**
 * @param {Row[]} rows
 * @param {string} sort
 * @param {"asc" | "desc"} order
 */
export function applySort(rows, sort, order) {
  const key = sort || "Name";
  const direction = order === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const left = String(a.values[key] ?? a.name);
    const right = String(b.values[key] ?? b.name);
    const numeric = Number(left) - Number(right);
    const cmp =
      left !== "" && right !== "" && Number.isFinite(numeric) && /^-?\d+(\.\d+)?$/.test(left) && /^-?\d+(\.\d+)?$/.test(right)
        ? numeric
        : left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
    return cmp * direction || a.name.localeCompare(b.name);
  });
}

/**
 * @param {Row[]} rows
 * @param {import("./schema.js").Schema} schema
 */
export function visibleRows(rows, schema) {
  return applySort(applyFilter(rows, schema.filter), schema.sort, schema.order);
}

/**
 * @param {Row[]} rows
 * @param {string} group
 * @param {string[]} [known]
 */
export function groupRows(rows, group, known = []) {
  /** @type {Map<string, Row[]>} */
  const groups = new Map();
  for (const name of known) groups.set(name, []);
  for (const row of rows) {
    const key = String(row.values[group] ?? "").trim() || "No value";
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return [...groups.entries()].map(([name, items]) => ({ name, rows: items }));
}

/** @param {string} value @param {import("./schema.js").Property} property */
export function displayValue(value, property) {
  const text = String(value ?? "").trim();
  if (!text) return "—";
  if (property.type === "checkbox") {
    return /^(true|yes|on|1)$/i.test(text) ? "Yes" : "No";
  }
  return text;
}
