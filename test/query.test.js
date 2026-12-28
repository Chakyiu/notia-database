import assert from "node:assert/strict";
import test from "node:test";
import { collectRows, groupRows, visibleRows } from "../lib/query.js";
import { databaseNoteText, readSchema, rowNoteText, updateSchema } from "../lib/schema.js";

const database = databaseNoteText("Reading list", "Reading list");

const notes = {
  "Reading list.md": database,
  "Reading list/Everyday Things.md": `---
Status: Doing
Tags: [design]
---

# Everyday Things
`,
  "Reading list/Systems.md": `---
Status: To do
---

# Systems
`,
  "Reading list/Done book.md": `---
Status: Done
---

# Done book
`,
  "Welcome.md": "# Welcome\n",
};

function schema() {
  const found = readSchema("Reading list.md", database);
  assert.ok(found);
  return found;
}

function rows() {
  const list = Object.entries(notes).map(([path, text]) => ({
    path,
    name: path.split("/").pop()?.replace(/\.md$/, "") ?? path,
    tags: [],
    text,
  }));
  return collectRows(list, schema(), (path) => notes[path]);
}

test("reads a database note", () => {
  const found = schema();
  assert.equal(found.source, "Reading list");
  assert.equal(found.view, "table");
  assert.equal(found.properties[0].name, "Status");
  assert.deepEqual(found.properties[0].options, ["To do", "Doing", "Done"]);
});

test("collects only notes in the source folder", () => {
  assert.deepEqual(
    rows()
      .map((row) => row.name)
      .sort(),
    ["Done book", "Everyday Things", "Systems"],
  );
});

test("row names drop the markdown extension", () => {
  const list = [
    { path: "Reading list/Systems.md", name: "Systems.md", tags: [] },
  ];
  const found = collectRows(list, schema(), (path) => notes[path]);
  assert.equal(found[0].name, "Systems");
});

test("filters, sorts, and groups rows", () => {
  const filtered = visibleRows(rows(), {
    ...schema(),
    filter: { property: "Status", op: "is-not", value: "Done" },
    sort: "Name",
    order: "asc",
  });
  assert.deepEqual(
    filtered.map((row) => row.name),
    ["Everyday Things", "Systems"],
  );
  const grouped = groupRows(rows(), "Status", ["To do", "Doing", "Done"]);
  assert.equal(grouped.find((column) => column.name === "Doing")?.rows[0].name, "Everyday Things");
});

test("new rows start in the first status", () => {
  const text = rowNoteText(schema(), "New book");
  assert.match(text, /Status: To do/);
  assert.match(text, /# New book/);
});

test("updating the view rewrites frontmatter and keeps the body", () => {
  const next = updateSchema(database, { view: "board", sort: "Status" });
  const found = readSchema("Reading list.md", next);
  assert.equal(found?.view, "board");
  assert.equal(found?.sort, "Status");
  assert.match(next, /Rows are the notes/);
});
