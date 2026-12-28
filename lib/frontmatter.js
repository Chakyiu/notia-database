// A small YAML frontmatter reader and writer. It understands the subset
// database notes and row notes use: scalars, comma lists, `-` lists, and one
// level of nested maps or list items.

/**
 * @typedef {{ key: string, value: string | string[] | Record<string, string> | Record<string, string>[] }} Field
 * @typedef {{ fields: Field[], body: string, hasFrontmatter: boolean, raw: string }} ParsedNote
 */

/** @param {unknown} text @returns {ParsedNote} */
export function parseNote(text) {
  const source = String(text ?? "");
  const lines = source.split("\n");
  if (lines[0]?.trimEnd() !== "---") {
    return { fields: [], body: source, hasFrontmatter: false, raw: "" };
  }
  let close = -1;
  for (let i = 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trimEnd();
    if (trimmed === "---" || trimmed === "...") {
      close = i;
      break;
    }
  }
  if (close === -1) {
    return { fields: [], body: source, hasFrontmatter: false, raw: "" };
  }
  const raw = lines.slice(1, close).join("\n");
  const body = lines.slice(close + 1).join("\n");
  return { fields: parseFields(lines.slice(1, close)), body, hasFrontmatter: true, raw };
}

/** @param {string[]} lines @returns {Field[]} */
function parseFields(lines) {
  /** @type {Field[]} */
  const fields = [];
  /** @type {Field | null} */
  let current = null;
  /** @type {Record<string, string> | null} */
  let item = null;

  const pushItem = () => {
    if (!current || !item) return;
    if (!Array.isArray(current.value)) current.value = [];
    /** @type {Record<string, string>[]} */ (current.value).push(item);
    item = null;
  };

  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const indented = /^\s/.test(line);
    const trimmed = line.trim();

    if (!indented) {
      pushItem();
      const split = splitKey(trimmed);
      if (!split) continue;
      current = { key: split.key, value: split.value === "" ? "" : parseScalar(split.value) };
      fields.push(current);
      continue;
    }

    if (!current) continue;

    if (trimmed.startsWith("- ")) {
      pushItem();
      const rest = trimmed.slice(2).trim();
      const nested = splitKey(rest);
      if (nested) {
        item = { [nested.key]: stringifyScalar(parseScalar(nested.value)) };
        if (!Array.isArray(current.value) || typeof current.value[0] === "string") {
          current.value = [];
        }
      } else {
        if (!Array.isArray(current.value) || (current.value.length && typeof current.value[0] !== "string")) {
          current.value = [];
        }
        /** @type {string[]} */ (current.value).push(stringifyScalar(parseScalar(rest)));
      }
      continue;
    }

    const nested = splitKey(trimmed);
    if (!nested) continue;
    if (item) {
      item[nested.key] = stringifyScalar(parseScalar(nested.value));
      continue;
    }
    if (!current.value || typeof current.value === "string" || Array.isArray(current.value)) {
      current.value = {};
    }
    if (!Array.isArray(current.value)) {
      /** @type {Record<string, string>} */ (current.value)[nested.key] = stringifyScalar(
        parseScalar(nested.value),
      );
    }
  }
  pushItem();
  return fields;
}

/** @param {string} line */
function splitKey(line) {
  const ix = line.indexOf(":");
  if (ix <= 0) return null;
  return { key: line.slice(0, ix).trim(), value: line.slice(ix + 1).trim() };
}

/** @param {string} raw @returns {string | string[]} */
function parseScalar(raw) {
  const value = raw.trim();
  if (!value) return "";
  if (value.startsWith("[") && value.endsWith("]")) {
    return splitList(value.slice(1, -1));
  }
  return unquote(value);
}

/** @param {string} raw */
function splitList(raw) {
  return raw
    .split(",")
    .map((item) => unquote(item.trim()))
    .filter(Boolean);
}

/** @param {string} raw */
function unquote(raw) {
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    return raw.slice(1, -1);
  }
  return raw;
}

/** @param {unknown} value */
function stringifyScalar(value) {
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (value && typeof value === "object") return "";
  return String(value ?? "");
}

/** @param {Field[]} fields @param {string} key */
export function fieldValue(fields, key) {
  const found = fields.find((field) => field.key.toLowerCase() === key.toLowerCase());
  return found ? found.value : undefined;
}

/** @param {unknown} value */
export function asString(value) {
  if (value == null) return "";
  if (Array.isArray(value)) {
    if (value.length && typeof value[0] === "object") return "";
    return value.map(String).join(", ");
  }
  if (typeof value === "object") return "";
  return String(value);
}

/** @param {unknown} value */
export function asList(value) {
  if (Array.isArray(value)) {
    if (value.length && typeof value[0] === "object") return [];
    return value.map(String).filter(Boolean);
  }
  const text = asString(value);
  if (!text) return [];
  return text.split(",").map((item) => item.trim()).filter(Boolean);
}

/** @param {unknown} value */
export function asMap(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return /** @type {Record<string, string>} */ (value);
  }
  return {};
}

/** @param {unknown} value */
export function isTruthy(value) {
  const text = asString(value).trim().toLowerCase();
  return text === "true" || text === "yes" || text === "on" || text === "1";
}

/**
 * Replaces or inserts a top-level scalar, keeping the rest of the note.
 * Nested values are written by `writeNote`.
 * @param {string} text
 * @param {string} key
 * @param {string} value
 */
export function setScalar(text, key, value) {
  const parsed = parseNote(text);
  const fields = parsed.fields.map((field) =>
    field.key.toLowerCase() === key.toLowerCase() ? { key: field.key, value } : field,
  );
  if (!fields.some((field) => field.key.toLowerCase() === key.toLowerCase())) {
    fields.push({ key, value });
  }
  return writeNote(fields, parsed.body);
}

/**
 * @param {Field[]} fields
 * @param {string} body
 */
export function writeNote(fields, body) {
  const yaml = fields.map(writeField).filter(Boolean).join("\n");
  const rest = String(body ?? "").replace(/^\n+/, "");
  return rest ? `---\n${yaml}\n---\n\n${rest}` : `---\n${yaml}\n---\n`;
}

/** @param {Field} field */
function writeField(field) {
  const key = field.key;
  const value = field.value;
  if (Array.isArray(value)) {
    if (!value.length) return `${key}: []`;
    if (typeof value[0] === "object") {
      const items = /** @type {Record<string, string>[]} */ (value).map((item) => {
        const entries = Object.entries(item);
        if (!entries.length) return "  -";
        const [first, ...rest] = entries;
        const head = `  - ${first[0]}: ${quote(first[1])}`;
        const tail = rest.map(([name, nested]) => `    ${name}: ${quote(nested)}`);
        return [head, ...tail].join("\n");
      });
      return `${key}:\n${items.join("\n")}`;
    }
    return `${key}: [${value.map((item) => quote(String(item))).join(", ")}]`;
  }
  if (value && typeof value === "object") {
    const lines = Object.entries(value).map(([name, nested]) => `  ${name}: ${quote(nested)}`);
    return lines.length ? `${key}:\n${lines.join("\n")}` : `${key}:`;
  }
  return `${key}: ${quote(String(value ?? ""))}`;
}

/** @param {string} value */
function quote(value) {
  if (value === "") return '""';
  if (/^[\w./+-]+$/.test(value) && !/^(true|false|yes|no|on|off|null)$/i.test(value)) {
    return value;
  }
  if (/[:#,[\]{}&*!|>'"%@`]|^\s|\s$/.test(value) || value.includes(",")) {
    return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return value;
}

/**
 * Reads a property from a row note. `tags` falls back to the note's tags.
 * @param {string} text
 * @param {string} name
 * @param {string[]} [tags]
 */
export function readProperty(text, name, tags = []) {
  const parsed = parseNote(text);
  const key = name.toLowerCase();
  if (key === "tags" || key === "tag") {
    const fromYaml = asList(fieldValue(parsed.fields, "tags") ?? fieldValue(parsed.fields, "tag"));
    return fromYaml.length ? fromYaml.join(", ") : tags.join(", ");
  }
  const value = fieldValue(parsed.fields, name);
  if (value == null) return "";
  return asList(value).length && Array.isArray(value) ? asList(value).join(", ") : asString(value);
}

/**
 * Writes one property on a row note, leaving the body and other fields alone.
 * @param {string} text
 * @param {string} name
 * @param {string} value
 */
export function writeProperty(text, name, value) {
  const parsed = parseNote(text);
  const key = name.toLowerCase() === "tag" ? "tags" : name;
  const fields = parsed.fields.filter((field) => field.key.toLowerCase() !== key.toLowerCase());
  if (key.toLowerCase() === "tags") {
    const list = value
      .split(",")
      .map((item) => item.trim().replace(/^#/, ""))
      .filter(Boolean);
    if (list.length) fields.push({ key: "tags", value: list });
  } else if (value !== "") {
    fields.push({ key, value });
  }
  const body = parsed.hasFrontmatter ? parsed.body : text;
  return writeNote(fields, body);
}
