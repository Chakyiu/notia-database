import assert from "node:assert/strict";
import test from "node:test";
import { parseNote, readProperty, setScalar, writeProperty } from "../lib/frontmatter.js";

test("reads scalars, lists, and nested properties", () => {
  const parsed = parseNote(`---
database: true
source: Reading list
properties:
  - name: Status
    type: select
    options: To do, Doing, Done
  - name: Tags
    type: tags
filter:
  property: Status
  op: is-not
  value: Done
---

# Reading list
`);
  assert.equal(parsed.hasFrontmatter, true);
  assert.equal(parsed.fields.find((field) => field.key === "database")?.value, "true");
  const properties = parsed.fields.find((field) => field.key === "properties")?.value;
  assert.equal(Array.isArray(properties), true);
  assert.equal(/** @type {{ name: string }[]} */ (properties)[0].name, "Status");
  const filter = parsed.fields.find((field) => field.key === "filter")?.value;
  assert.equal(/** @type {{ op: string }} */ (filter).op, "is-not");
  assert.match(parsed.body, /# Reading list/);
});

test("writes a property without dropping the body", () => {
  const next = writeProperty("# Hello\n", "Status", "Doing");
  assert.match(next, /Status: Doing/);
  assert.match(next, /# Hello/);
  assert.equal(readProperty(next, "Status"), "Doing");
});

test("updates tags as a list", () => {
  const next = writeProperty("---\nStatus: To do\n---\n\n# Row\n", "Tags", "design, systems");
  assert.equal(readProperty(next, "Tags"), "design, systems");
  assert.equal(readProperty(next, "Status"), "To do");
});

test("setScalar keeps other fields", () => {
  const next = setScalar("---\ndatabase: true\nview: table\n---\n\nBody\n", "view", "board");
  assert.match(next, /view: board/);
  assert.match(next, /database: true/);
  assert.match(next, /Body/);
});
