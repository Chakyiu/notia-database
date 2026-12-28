import {
  asList,
  asMap,
  asString,
  fieldValue,
  isTruthy,
  parseNote,
  writeNote,
} from "./frontmatter.js";
import { cleanFolder, cleanTitle, fileStem, joinPath, noteKey } from "./paths.js";

/** @typedef {"text" | "select" | "date" | "checkbox" | "number" | "tags"} PropertyType */
/**
 * @typedef {{ name: string, type: PropertyType, options: string[] }} Property
 * @typedef {{ property: string, op: string, value: string }} Filter
 * @typedef {{
 *   path: string,
 *   title: string,
 *   source: string,
 *   view: "table" | "board",
 *   properties: Property[],
 *   filter: Filter | null,
 *   sort: string,
 *   order: "asc" | "desc",
 *   group: string,
 * }} Schema
 */

export const PROPERTY_TYPES = /** @type {PropertyType[]} */ ([
  "text",
  "select",
  "date",
  "checkbox",
  "number",
  "tags",
]);

export const FILTER_OPS = [
  { id: "is", label: "is" },
  { id: "is-not", label: "is not" },
  { id: "contains", label: "contains" },
  { id: "empty", label: "is empty" },
  { id: "not-empty", label: "is not empty" },
];

/** @param {unknown} type @returns {PropertyType} */
export function propertyType(type) {
  const value = String(type ?? "text").toLowerCase();
  return PROPERTY_TYPES.includes(/** @type {PropertyType} */ (value))
    ? /** @type {PropertyType} */ (value)
    : "text";
}

/** @param {string} text */
export function isDatabaseNote(text) {
  const parsed = parseNote(text);
  return isTruthy(fieldValue(parsed.fields, "database"));
}

/**
 * @param {string} path
 * @param {string} text
 * @returns {Schema | null}
 */
export function readSchema(path, text) {
  if (!isDatabaseNote(text)) return null;
  const parsed = parseNote(text);
  const title = fileStem(path);
  const sourceField = cleanFolder(asString(fieldValue(parsed.fields, "source")));
  const source = sourceField === null ? defaultSource(path) : sourceField || defaultSource(path);
  const view = asString(fieldValue(parsed.fields, "view")).toLowerCase() === "board" ? "board" : "table";
  const properties = readProperties(parsed.fields);
  const filter = readFilter(parsed.fields);
  const sort = asString(fieldValue(parsed.fields, "sort")) || "Name";
  const order = asString(fieldValue(parsed.fields, "order")).toLowerCase() === "desc" ? "desc" : "asc";
  const group =
    asString(fieldValue(parsed.fields, "group")) ||
    properties.find((property) => property.type === "select")?.name ||
    properties[0]?.name ||
    "Name";
  return {
    path: noteKey(path),
    title,
    source,
    view,
    properties,
    filter,
    sort,
    order,
    group,
  };
}

/** @param {string} path */
export function defaultSource(path) {
  const folder = noteKey(path);
  return folder;
}

/** @param {import("./frontmatter.js").Field[]} fields @returns {Property[]} */
function readProperties(fields) {
  const raw = fieldValue(fields, "properties");
  /** @type {Property[]} */
  const properties = [];
  if (Array.isArray(raw) && raw.length && typeof raw[0] === "object") {
    for (const item of /** @type {Record<string, string>[]} */ (raw)) {
      const name = String(item.name ?? "").trim();
      if (!name || name.toLowerCase() === "name") continue;
      properties.push({
        name,
        type: propertyType(item.type),
        options: asList(item.options),
      });
    }
  } else {
    for (const name of asList(raw)) {
      if (!name || name.toLowerCase() === "name") continue;
      properties.push({ name, type: "text", options: [] });
    }
  }
  return properties.length ? properties : defaultProperties();
}

export function defaultProperties() {
  return [
    { name: "Status", type: /** @type {PropertyType} */ ("select"), options: ["To do", "Doing", "Done"] },
    { name: "Tags", type: /** @type {PropertyType} */ ("tags"), options: [] },
  ];
}

/** @param {import("./frontmatter.js").Field[]} fields @returns {Filter | null} */
function readFilter(fields) {
  const raw = fieldValue(fields, "filter");
  const map = asMap(raw);
  const property = String(map.property ?? "").trim();
  if (!property) return null;
  const op = FILTER_OPS.some((item) => item.id === map.op) ? map.op : "is";
  return { property, op, value: String(map.value ?? "") };
}

/**
 * @param {string} title
 * @param {string} source
 */
export function databaseNoteText(title, source) {
  const name = cleanTitle(title);
  return writeNote(
    [
      { key: "database", value: "true" },
      { key: "source", value: source },
      { key: "view", value: "table" },
      { key: "sort", value: "Name" },
      { key: "order", value: "asc" },
      { key: "group", value: "Status" },
      {
        key: "properties",
        value: [
          { name: "Status", type: "select", options: "To do, Doing, Done" },
          { name: "Tags", type: "tags", options: "" },
        ],
      },
    ],
    `# ${name}\n\nRows are the notes in **${source}**. Each row is a Markdown note. Properties live in its frontmatter.\n`,
  );
}

/**
 * @param {string} text
 * @param {Partial<Schema>} patch
 */
export function updateSchema(text, patch) {
  const parsed = parseNote(text);
  const current = readSchema("Database.md", text);
  if (!current) return text;
  const next = { ...current, ...patch, properties: patch.properties ?? current.properties };
  const keep = parsed.fields.filter(
    (field) =>
      ![
        "database",
        "source",
        "view",
        "properties",
        "filter",
        "sort",
        "order",
        "group",
      ].includes(field.key.toLowerCase()),
  );
  /** @type {import("./frontmatter.js").Field[]} */
  const fields = [
    { key: "database", value: "true" },
    { key: "source", value: next.source },
    { key: "view", value: next.view },
    { key: "sort", value: next.sort },
    { key: "order", value: next.order },
    { key: "group", value: next.group },
    {
      key: "properties",
      value: next.properties.map((property) => ({
        name: property.name,
        type: property.type,
        options: property.options.join(", "),
      })),
    },
  ];
  if (next.filter?.property) {
    fields.push({
      key: "filter",
      value: {
        property: next.filter.property,
        op: next.filter.op,
        value: next.filter.value,
      },
    });
  }
  return writeNote([...fields, ...keep], parsed.body);
}

/**
 * Default frontmatter for a new row.
 * @param {Schema} schema
 * @param {string} title
 */
export function rowNoteText(schema, title) {
  /** @type {import("./frontmatter.js").Field[]} */
  const fields = [];
  for (const property of schema.properties) {
    if (property.type === "select" && property.options[0]) {
      fields.push({ key: property.name, value: property.options[0] });
    } else if (property.type === "checkbox") {
      fields.push({ key: property.name, value: "false" });
    }
  }
  const body = `# ${cleanTitle(title)}\n`;
  return fields.length ? writeNote(fields, body) : body;
}

/** @param {string} folder @param {string} title */
export function databasePath(folder, title) {
  return joinPath(folder, `${cleanTitle(title)}.md`);
}
