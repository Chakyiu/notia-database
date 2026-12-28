import assert from "node:assert/strict";
import test from "node:test";
import DatabasePlugin from "../main.js";
import { notices } from "./support/notia-stub.mjs";
import { makeVault, makeWorkspace } from "./support/vault.mjs";
import { databaseNoteText } from "../lib/schema.js";

/**
 * @param {{ notes?: Record<string, string>, data?: unknown }} [options]
 */
function setup(options = {}) {
  const vault = makeVault(options.notes ?? {});
  const workspace = makeWorkspace(vault);
  const app = { vault, workspace, metadata: {} };
  const plugin = new DatabasePlugin(app, {
    id: "database",
    name: "Database",
    dir: ".notia/plugins/database",
  });
  if ("data" in options) plugin.data = options.data;
  notices.length = 0;
  return { vault, workspace, plugin };
}

test("onload registers the panel, commands, and ribbon", async () => {
  const { plugin } = setup();
  await plugin.onload();
  assert.deepEqual([...plugin.commands.keys()].sort(), ["add-row", "new", "show"]);
  assert.equal(plugin.panels[0].options.id, "database");
  assert.equal(plugin.panels[0].options.side, "right");
  assert.equal(plugin.ribbonIcons[0].title, "Database");
  assert.equal(plugin.settingTabs.length, 1);
});

test("creates a database note and a row", async () => {
  const { plugin, vault, workspace } = setup();
  await plugin.onload();
  plugin.commands.get("new")?.callback();
  assert.equal(vault.exists("Untitled database.md"), true);
  assert.match(vault.text("Untitled database.md") ?? "", /database: true/);
  plugin.newTitle = "First row";
  plugin.commands.get("add-row")?.callback();
  assert.equal(vault.exists("Untitled database/First row.md"), true);
  assert.match(vault.text("Untitled database/First row.md") ?? "", /Status: To do/);
  assert.equal(workspace.opened(), "Untitled database/First row.md");
});

test("opening a database note selects it", async () => {
  const { plugin, workspace } = setup({
    notes: {
      "Reading list.md": databaseNoteText("Reading list", "Reading list"),
      "Reading list/Systems.md": "---\nStatus: To do\n---\n\n# Systems\n",
    },
  });
  await plugin.onload();
  workspace.openNote("Reading list.md");
  assert.equal(plugin.activePath, "Reading list");
  assert.ok(plugin.panels[0].shown >= 1);
  const rendered = plugin.panels[0].options.render();
  assert.equal(rendered.type, "dock");
});

test("saving a property writes the row note", async () => {
  const { plugin, vault, workspace } = setup({
    notes: {
      "Reading list.md": databaseNoteText("Reading list", "Reading list"),
      "Reading list/Systems.md": "---\nStatus: To do\n---\n\n# Systems\n",
    },
  });
  await plugin.onload();
  workspace.openNote("Reading list.md");
  plugin.saveProperty("Reading list/Systems.md", "Status", "Doing");
  assert.match(vault.text("Reading list/Systems.md") ?? "", /Status: Doing/);
});
