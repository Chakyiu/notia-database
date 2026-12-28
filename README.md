# Database

A Notia community plugin. It shows a folder of notes as a table or a board, the way a Notion database does. Each row is a Markdown note. Properties live in that note's YAML frontmatter, so the files stay readable without the plugin.

A database is itself a note, with `database: true` in its frontmatter. **New database** writes that note and uses a folder of the same name for the rows.

## Install

Notia loads plugins from `.notia/plugins` inside the vault, one folder per plugin, named after the plugin id. Put this folder there as `database`.

On macOS and Linux, link it so the code you edit here is what the vault runs:

```bash
mkdir -p "/path/to/vault/.notia/plugins"
ln -s "/path/to/notia-database" "/path/to/vault/.notia/plugins/database"
```

On Windows, copy the folder instead — a symlink needs Developer Mode or an elevated shell:

```bat
xcopy /E /I notia-database "%USERPROFILE%\vault\.notia\plugins\database"
```

Open the vault, then turn **Database** on in **Settings → Plugins**. Saving a file in this folder reloads the plugin.

## Use

The table button on the ribbon, or **Show database** (`⌘⇧D`), opens the panel on the right.

1. Run **New database**. Notia opens a note such as `Untitled database.md`.
2. **Add row** creates a note in the matching folder, `Untitled database/`.
3. Select a row to edit its properties. **Open** shows the Markdown note.
4. Switch **Table** and **Board**. Board groups rows by Status, or by another property you pick.

The database note stores the source folder, the properties, the view, the filter, and the sort. A row looks like this:

```md
---
Status: Doing
Tags: [design]
---

# The Design of Everyday Things
```

Rename or delete a row from the Files panel. The plugin API can create and edit notes; it cannot rename or delete them.

Settings chooses the folder for new databases, and whether opening a database note also opens the panel.

## Develop

`notia.d.ts` is a copy of the plugin API, so this folder does not depend on where Notia's source is. `jsconfig.json` points editors at it. When Notia's API changes, copy the new one from `crates/notia-js/notia.d.ts` in Notia, or from `.notia/plugins/notia.d.ts`.

## Check

```bash
npm test
npx -p typescript tsc -p jsconfig.json
```
