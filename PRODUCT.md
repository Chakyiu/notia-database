# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: a Notia community plugin (`manifest.json` + `main.js`). Notia draws the panel with its own theme and controls.

Inferred from the Notia plugin contract and the request. Not confirmed in an interview.

## Users

Someone keeping a vault of Markdown notes in Notia who wants to scan and edit a set of related notes as rows, without leaving the files those notes already are.

Inferred.

## Product Purpose

Show a folder of notes as a table or a board. Creating a database, adding a row, and changing a property should write ordinary Markdown notes.

Success means a person can create a database, add rows, switch views, and edit a property, and the vault still contains plain notes.

## Positioning

Rows are notes, and properties are frontmatter. A neighboring database that stored rows only inside one JSON file could not keep links, search, and backlinks working on those rows.

## Operating Context

Installed as a folder in `.notia/plugins` and enabled in Settings → Plugins. Used from the right sidebar, the ribbon, and the command palette. The host draws the panel.

## Capabilities and Constraints

Confirmed by the Notia plugin API:

- Read, create, and modify Markdown notes. No rename or delete.
- Draw a sidebar panel, a ribbon button, commands, and a settings page.
- Cannot register a new note type or replace the editor pane.

Open: whether a later version should take over the editor when a database note is open. That needs a host API this plugin does not have.

## Product Principles

- Keep every row a Markdown note.
- Write properties into frontmatter the note can keep without the plugin.
- Say when an action belongs in Files, such as renaming a row.
