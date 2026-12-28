import { Notice, Plugin, ui } from "notia";
import { writeProperty } from "./lib/frontmatter.js";
import {
  availablePath,
  cleanFolder,
  cleanTitle,
  fileStem,
  isMarkdownPath,
  noteKey,
  sameNote,
  withMarkdown,
} from "./lib/paths.js";
import { collectRows, displayValue, groupRows, visibleRows } from "./lib/query.js";
import {
  FILTER_OPS,
  PROPERTY_TYPES,
  databaseNoteText,
  defaultSource,
  isDatabaseNote,
  readSchema,
  rowNoteText,
  updateSchema,
} from "./lib/schema.js";
import { settingsFrom } from "./lib/settings.js";

export default class DatabasePlugin extends Plugin {
  /**
   * @param {import("notia").App} app
   * @param {import("notia").PluginManifest} manifest
   */
  constructor(app, manifest) {
    super(app, manifest);
    this.settings = settingsFrom(null);
    /** @type {string | null} */
    this.activePath = null;
    /** @type {string | null} */
    this.selectedRow = null;
    /** @type {Record<string, string>} */
    this.drafts = {};
    this.newTitle = "";
    this.newProperty = "";
    /** @type {import("notia").PanelHandle | undefined} */
    this.panel = undefined;
    /** @type {import("notia").SettingTabHandle | undefined} */
    this.tab = undefined;
  }

  async onload() {
    try {
      this.settings = settingsFrom(await this.loadData());
    } catch {
      this.settings = settingsFrom(null);
    }

    this.tab = this.addSettingTab({
      icon: "table",
      render: () => this.renderSettings(),
    });
    this.panel = this.addPanel({
      id: "database",
      title: "Database",
      icon: "table",
      side: "right",
      render: () => this.renderPanel(),
    });
    this.addRibbonIcon("table", "Database", () => this.panel?.show());
    this.addCommand({
      id: "show",
      name: "Show database",
      icon: "table",
      hotkey: "secondary-shift-d",
      callback: () => this.showActive(),
    });
    this.addCommand({
      id: "new",
      name: "New database",
      icon: "table",
      callback: () => this.createDatabase("Untitled database"),
    });
    this.addCommand({
      id: "add-row",
      name: "Add database row",
      icon: "plus",
      callback: () => this.addRow(),
    });

    this.registerEvent(this.app.vault.on("change", () => this.refresh()));
    this.registerEvent(this.app.workspace.on("file-open", (note) => this.onFileOpen(note)));
    this.registerEvent(this.app.workspace.on("editor-change", () => this.refresh()));
    this.onFileOpen(this.app.workspace.getActiveNote());
  }

  refresh() {
    this.panel?.refresh();
  }

  /** @param {import("notia").ActiveNote | null} note */
  onFileOpen(note) {
    if (note && isMarkdownPath(note.path) && isDatabaseNote(note.text)) {
      this.activePath = noteKey(note.path);
      this.selectedRow = null;
      this.drafts = {};
      if (this.settings.openOnDatabase) this.panel?.show();
    } else if (note) {
      const owner = this.databaseForRow(note.path);
      if (owner) this.activePath = owner.path;
    }
    this.refresh();
  }

  showActive() {
    const note = this.app.workspace.getActiveNote();
    if (note && isDatabaseNote(note.text)) this.activePath = noteKey(note.path);
    this.panel?.show();
    this.refresh();
  }

  /** @param {"folder" | "openOnDatabase"} key @param {string | boolean} value */
  setSetting(key, value) {
    this.settings = settingsFrom({ ...this.settings, [key]: value });
    this.saveData(this.settings);
    this.tab?.refresh();
  }

  renderSettings() {
    return [
      ui.setting(
        "Folder",
        ui.textInput(this.settings.folder, (folder) => this.setSetting("folder", folder)),
        {
          description: "Where New database puts the database note. Leave empty for the vault root.",
        },
      ),
      ui.setting(
        "Open the panel with a database",
        ui.toggle(this.settings.openOnDatabase, (value) => this.setSetting("openOnDatabase", value)),
        { description: "Shows this panel when you open a database note." },
      ),
    ];
  }

  databases() {
    /** @type {import("./lib/schema.js").Schema[]} */
    const found = [];
    for (const note of this.markdownNotes()) {
      try {
        const schema = readSchema(note.path, this.readNote(note.path));
        if (schema) found.push(schema);
      } catch {
        // A note that cannot be read is left out of the list.
      }
    }
    return found.sort((a, b) => a.title.localeCompare(b.title));
  }

  markdownNotes() {
    return this.app.vault.getNotes().filter((note) => isMarkdownPath(note.path) || !note.path.includes("."));
  }

  /** @param {string} path */
  readNote(path) {
    const active = this.app.workspace.getActiveNote();
    if (active && sameNote(active.path, path)) return active.text;
    return this.app.vault.read(path);
  }

  current() {
    const list = this.databases();
    if (!list.length) return null;
    return list.find((schema) => sameNote(schema.path, this.activePath ?? "")) ?? list[0];
  }

  /** @param {string} path */
  databaseForRow(path) {
    return this.databases().find(
      (schema) =>
        !sameNote(schema.path, path) &&
        noteKey(path).toLowerCase().startsWith(`${noteKey(schema.source).toLowerCase()}/`),
    );
  }

  renderPanel() {
    const databases = this.databases();
    if (!databases.length) {
      return ui.dock(
        [
          ui.empty("No database yet. A database is a note that lists the notes in a folder as a table."),
          ui.button("New database", () => this.createDatabase("Untitled database"), {
            icon: "plus",
            variant: "primary",
          }),
        ],
        ui.text("Each row is a Markdown note.", { muted: true, small: true }),
      );
    }

    const schema = this.current();
    if (!schema) return ui.empty("No database yet.");
    this.activePath = schema.path;

    const rows = visibleRows(
      collectRows(this.markdownNotes(), schema, (path) => this.readNote(path)),
      schema,
    );
    const selected = rows.find((row) => sameNote(row.path, this.selectedRow ?? "")) ?? null;

    const view = schema.view === "board" ? this.renderBoard(schema, rows) : this.renderTable(schema, rows);
    /** @type {import("notia").Child[]} */
    const body = [...(Array.isArray(view) ? view : [view])];
    if (selected) body.push(...this.renderRowEditor(schema, selected));
    body.push(...this.renderSchemaEditor(schema));

    return ui.dock(body, this.renderFooter(schema, rows.length), this.renderHeader(databases, schema));
  }

  /**
   * @param {import("./lib/schema.js").Schema[]} databases
   * @param {import("./lib/schema.js").Schema} schema
   */
  renderHeader(databases, schema) {
    return [
      ui.dropdown(
        schema.path,
        databases.map((item) => /** @type {[string, string]} */ ([item.path, item.title])),
        (path) => this.openDatabase(path),
      ),
      ui.row(
        [
          ui.button("Table", () => this.setView(schema, "table"), {
            variant: schema.view === "table" ? "primary" : "ghost",
          }),
          ui.button("Board", () => this.setView(schema, "board"), {
            variant: schema.view === "board" ? "primary" : "ghost",
          }),
          ui.button("", () => this.app.workspace.openNote(withMarkdown(schema.path)), {
            icon: "file-text",
            variant: "ghost",
            tooltip: "Open the database note",
          }),
        ],
        { wrap: false, gap: 4 },
      ),
    ];
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {number} count
   */
  renderFooter(schema, count) {
    return [
      ui.row(
        [
          ui.textInput(this.newTitle, (value) => {
            this.newTitle = value;
          }, { placeholder: "Row name" }),
          ui.button("Add row", () => this.addRow(), { icon: "plus", variant: "primary" }),
        ],
        { wrap: false, gap: 6 },
      ),
      ui.text(`${count} ${count === 1 ? "row" : "rows"} in ${schema.source}`, { muted: true, small: true }),
    ];
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {import("./lib/query.js").Row[]} rows
   */
  renderTable(schema, rows) {
    const columns = ["Name", ...schema.properties.slice(0, 2).map((property) => property.name)];
    const header = ui.row(
      columns.map((name) => ui.text(name, { muted: true, small: true, bold: true })),
      { columns: columns.length, gap: 6, align: "start", rowHeight: 22 },
    );
    if (!rows.length) {
      return [header, ui.empty("No rows match. Add a row, or clear the filter.")];
    }
    return [
      header,
      ...rows.map((row) =>
        ui.row(
          columns.map((name) => {
            if (name === "Name") {
              return ui.button(row.name, () => this.selectRow(row.path), {
                variant: sameNote(row.path, this.selectedRow ?? "") ? "primary" : "ghost",
                tooltip: "Select this row",
              });
            }
            const property = schema.properties.find((item) => item.name === name);
            const value = property ? displayValue(row.values[name], property) : row.values[name] || "—";
            return ui.text(value, { small: true });
          }),
          { columns: columns.length, gap: 6, align: "start" },
        ),
      ),
    ];
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {import("./lib/query.js").Row[]} rows
   */
  renderBoard(schema, rows) {
    const group = schema.properties.find((property) => property.name === schema.group);
    const known = group?.type === "select" ? group.options : [];
    const groups = groupRows(rows, schema.group, known);
    if (!rows.length && !known.length) {
      return ui.empty("No rows match. Add a row, or clear the filter.");
    }
    /** @type {import("notia").Child[]} */
    const body = [];
    for (const column of groups) {
      body.push(ui.heading(`${column.name} · ${column.rows.length}`));
      if (!column.rows.length) {
        body.push(ui.text("No rows", { muted: true, small: true }));
        continue;
      }
      body.push(
        ui.list(
          column.rows.map((row) => ({
            title: row.name,
            subtitle: schema.properties
              .filter((property) => property.name !== schema.group)
              .slice(0, 2)
              .map((property) => displayValue(row.values[property.name], property))
              .filter((value) => value !== "—")
              .join(" · "),
            icon: sameNote(row.path, this.selectedRow ?? "") ? "check" : "file-text",
            onClick: () => this.selectRow(row.path),
          })),
          { compact: true },
        ),
      );
    }
    return body;
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {import("./lib/query.js").Row} row
   */
  renderRowEditor(schema, row) {
    /** @type {import("notia").Child[]} */
    const fields = [
      ui.separator(),
      ui.row(
        [
          ui.heading(row.name),
          ui.button("Open", () => this.app.workspace.openNote(row.path), {
            variant: "outline",
            tooltip: "Open this note",
          }),
        ],
        { spread: true, wrap: false },
      ),
    ];
    for (const property of schema.properties) {
      const value = this.drafts[property.name] ?? row.values[property.name] ?? "";
      fields.push(ui.text(property.name, { muted: true, small: true }));
      fields.push(this.renderPropertyControl(row.path, property, value));
    }
    return fields;
  }

  /**
   * @param {string} path
   * @param {import("./lib/schema.js").Property} property
   * @param {string} value
   */
  renderPropertyControl(path, property, value) {
    if (property.type === "select") {
      const options = property.options.length ? property.options : [value || "—"];
      return ui.dropdown(value || options[0], options, (next) => this.saveProperty(path, property.name, next));
    }
    if (property.type === "checkbox") {
      const on = /^(true|yes|on|1)$/i.test(value);
      return ui.toggle(on, (next) => this.saveProperty(path, property.name, next ? "true" : "false"));
    }
    if (property.type === "number") {
      const number = Number(value);
      return ui.numberInput(Number.isFinite(number) ? number : 0, (next) =>
        this.saveProperty(path, property.name, String(next)),
      );
    }
    return ui.textArea(value, (next) => {
      this.drafts[property.name] = next;
    }, {
      id: `${noteKey(path)}:${property.name}`,
      rows: 1,
      maxRows: 3,
      placeholder: property.type === "date" ? "YYYY-MM-DD" : property.name,
      onSubmit: (next) => this.saveProperty(path, property.name, next),
    });
  }

  /** @param {import("./lib/schema.js").Schema} schema */
  renderSchemaEditor(schema) {
    const names = ["Name", ...schema.properties.map((property) => property.name)];
    return [
      ui.separator(),
      ui.heading("View"),
      ui.row(
        [
          ui.dropdown(schema.sort, names, (sort) => this.patchSchema(schema, { sort })),
          ui.dropdown(
            schema.order,
            [
              ["asc", "Ascending"],
              ["desc", "Descending"],
            ],
            (order) => this.patchSchema(schema, { order: order === "desc" ? "desc" : "asc" }),
          ),
        ],
        { wrap: false, gap: 6 },
      ),
      ui.dropdown(
        schema.filter?.property ?? "",
        [
          ["", "No filter"],
          ...schema.properties.map(
            (property) => /** @type {[string, string]} */ ([property.name, property.name]),
          ),
        ],
        (property) =>
          this.patchSchema(schema, {
            filter: property
              ? { property, op: schema.filter?.op ?? "is", value: schema.filter?.value ?? "" }
              : null,
          }),
      ),
      schema.filter
        ? ui.row(
            [
              ui.dropdown(
                schema.filter.op,
                FILTER_OPS.map((item) => [item.id, item.label]),
                (op) =>
                  this.patchSchema(schema, {
                    filter: { property: schema.filter?.property ?? "", op, value: schema.filter?.value ?? "" },
                  }),
              ),
              schema.filter.op === "empty" || schema.filter.op === "not-empty"
                ? ui.text("")
                : ui.textInput(schema.filter.value, (value) =>
                    this.patchSchema(schema, {
                      filter: {
                        property: schema.filter?.property ?? "",
                        op: schema.filter?.op ?? "is",
                        value,
                      },
                    }),
                  ),
            ],
            { wrap: false, gap: 6 },
          )
        : null,
      schema.view === "board"
        ? ui.dropdown(
            schema.group,
            schema.properties.map(
              (property) =>
                /** @type {[string, string]} */ ([property.name, `Group by ${property.name}`]),
            ),
            (group) => this.patchSchema(schema, { group }),
          )
        : null,
      ui.row(
        [
          ui.textInput(this.newProperty, (value) => {
            this.newProperty = value;
          }, { placeholder: "New property" }),
          ui.button("Add", () => this.addProperty(schema), { variant: "outline" }),
        ],
        { wrap: false, gap: 6 },
      ),
    ];
  }

  /** @param {string} path */
  selectRow(path) {
    this.commitDrafts();
    this.selectedRow = path;
    this.drafts = {};
    this.refresh();
  }

  commitDrafts() {
    if (!this.selectedRow) return;
    for (const [name, value] of Object.entries(this.drafts)) {
      this.saveProperty(this.selectedRow, name, value, false);
    }
    this.drafts = {};
  }

  /**
   * @param {string} path
   * @param {string} name
   * @param {string} value
   * @param {boolean} [refresh]
   */
  saveProperty(path, name, value, refresh = true) {
    try {
      const next = writeProperty(this.readNote(path), name, value);
      this.writeNote(path, next);
      delete this.drafts[name];
      if (refresh) this.refresh();
    } catch (error) {
      new Notice(failure(error));
    }
  }

  /** @param {string} path @param {string} text */
  writeNote(path, text) {
    const active = this.app.workspace.getActiveNote();
    const editor = this.app.workspace.getActiveEditor();
    if (active && editor && sameNote(active.path, path)) {
      editor.setValue(text);
      return;
    }
    this.app.vault.modify(path, text);
  }

  /** @param {string} path */
  openDatabase(path) {
    this.commitDrafts();
    this.activePath = noteKey(path);
    this.selectedRow = null;
    this.drafts = {};
    this.app.workspace.openNote(withMarkdown(path));
    this.refresh();
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {"table" | "board"} view
   */
  setView(schema, view) {
    this.patchSchema(schema, { view });
  }

  /**
   * @param {import("./lib/schema.js").Schema} schema
   * @param {Partial<import("./lib/schema.js").Schema>} patch
   */
  patchSchema(schema, patch) {
    try {
      const text = this.readNote(schema.path);
      this.writeNote(schema.path, updateSchema(text, patch));
      this.refresh();
    } catch (error) {
      new Notice(failure(error));
    }
  }

  /** @param {import("./lib/schema.js").Schema} schema */
  addProperty(schema) {
    const name = cleanTitle(this.newProperty);
    if (!this.newProperty.trim()) {
      new Notice("Name the property first.");
      return;
    }
    if (name.toLowerCase() === "name" || schema.properties.some((property) => property.name.toLowerCase() === name.toLowerCase())) {
      new Notice(`“${name}” is already a property.`);
      return;
    }
    this.newProperty = "";
    this.patchSchema(schema, {
      properties: [...schema.properties, { name, type: PROPERTY_TYPES[0], options: [] }],
    });
  }

  /** @param {string} title */
  createDatabase(title) {
    const folder = cleanFolder(this.settings.folder);
    if (folder === null) {
      new Notice("The database folder in settings is not a valid vault path.");
      return;
    }
    const name = cleanTitle(title);
    try {
      const path = availablePath(folder, name, (candidate) => this.app.vault.exists(candidate));
      const source = defaultSource(path);
      const created = this.app.vault.create(path, databaseNoteText(fileStem(path), source));
      this.activePath = noteKey(created);
      this.selectedRow = null;
      this.app.workspace.openNote(created);
      this.panel?.show();
      this.refresh();
      new Notice(`Created ${created}`);
    } catch (error) {
      new Notice(failure(error));
    }
  }

  addRow() {
    const schema = this.current();
    if (!schema) {
      new Notice("Create a database first.");
      this.panel?.show();
      return;
    }
    const title = cleanTitle(this.newTitle || "Untitled");
    try {
      const path = availablePath(schema.source, title, (candidate) => this.app.vault.exists(candidate));
      const created = this.app.vault.create(path, rowNoteText(schema, fileStem(path)));
      this.newTitle = "";
      this.selectedRow = created;
      this.drafts = {};
      this.app.workspace.openNote(created);
      this.refresh();
    } catch (error) {
      new Notice(failure(error));
    }
  }
}

/** @param {unknown} error */
function failure(error) {
  return error instanceof Error ? error.message : String(error);
}
