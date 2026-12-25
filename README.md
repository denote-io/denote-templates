# Templates

Insert note templates and expand reusable snippets in Markdown notes, with date,
time, and note variables. Templates and snippets are ordinary notes in the
vault.

This is an optional [Denote](https://github.com/denote-io/denote) plugin. Its
user guide is [guide.md](guide.md); Denote shows the same guide in
**Settings → Plugins**.

## Install

The plugin is not in Denote's built-in catalog yet. Until it is, build the
archive and load it in Denote Development as described under
[Development](#development).

Once listed, enable **Templates** from **Settings → Plugins** in Denote. Denote
downloads the release archive pinned in its catalog, verifies its size and
SHA-256 digest, and only then loads the plugin in an isolated worker.

## Development

Use the Node.js version in `.node-version`.

```bash
npm ci
npm run typecheck
npm test
npm run check     # manifest, guide, and import boundaries
npm run package   # build, verify, and write .plugin-artifacts/denote.templates-<version>.tgz
```

`npm run dev` rebuilds `.plugin-dev/denote.templates.tgz` on every change. Load
it in Denote Development from **Settings → Plugins → Load local plugin
archive**. Disable the local plugin before loading rebuilt bytes with the same
ID.

The build uses the [Denote plugin SDK](https://github.com/denote-io/denote-plugin-sdk)
and its `denote-plugin` command. The pinned Vite and Rolldown versions keep
archive bytes stable. The plugin has no runtime dependency besides the SDK.

## How it works

`src/index.ts` exports the plugin and `src/plugin.ts` wires it to the host. The
rest is pure and tested on its own:

- `src/variables.ts` formats dates and replaces `{{variables}}`.
- `src/frontmatter.ts` splits a note and adds the template's frontmatter keys
  that the note lacks. It works on lines and never rewrites the note's own YAML.
- `src/apply.ts` puts a template into a note and keeps its line endings.
- `src/snippets.ts` reads snippets from level-two headings and replaces
  shortcuts outside code.
- `src/registry.ts` holds the known templates and their command IDs.
- `src/currentNote.ts` tracks the note that was opened or edited last.

A plugin cannot list a folder and gets no event for the focused tab. So:

- A template becomes known when a note inside the templates folder is opened or
  saved. The paths are kept in the plugin's storage, and each one registers a
  command `denote.templates.insert.<hash of the path>`.
- The target is the open Markdown note with the most recent `opened`, `changed`,
  or `saved` event that is neither a template nor the snippets note.

Every write happens inside a command, on an existing note, with the version of
the read in the same command. Activation only registers commands and the
sidebar view.

The sidebar view is plain text. Registering it again under the same ID replaces
it in place, so the view stays selected while it updates.

## Not yet possible

These parts of the idea need host capabilities that plugin API 1 does not have:

- **Create a note from a template.** `workspace-write` only overwrites an
  existing file. It needs a capability to create a file at a path.
- **Insert at the cursor or expand a shortcut while typing.** Plugins get no
  selection, cursor, or text input hook. It needs an editor insertion or
  completion surface.
- **Find templates without opening them.** There is no directory listing. It
  needs a capability to list the files of a vault folder.
- **Ask for values when inserting.** Commands take no arguments and plugins
  cannot show an input. It needs a prompt or form surface.
- **Know the focused note.** Note events have no focus kind, so the plugin uses
  the note that was opened or edited last.

## Release

Published versions are immutable. To release a change:

1. Bump `version` in both `plugin.json` and `package.json`.
2. Merge to `main` with CI passing.
3. Run the **Release** workflow. It builds, verifies, and publishes
   `denote.templates-<version>.tgz` as the `v<version>` release asset.
4. Add or update the plugin's entry in Denote's catalog to the new release so
   the application offers it.

## License

[MIT](LICENSE).
