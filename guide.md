# Templates

## Purpose

Insert note templates into the note you are working on, and expand short
snippet shortcuts into reusable text. Templates and snippets are ordinary
Markdown notes in your vault, and can use date, time, and note variables.

## Enablement and permissions

This plugin requires Denote 1.1.14 or newer and is disabled by default. Enabling
it asks for four permissions:

- **Commands** adds one command for each template and one to expand snippets.
- **Sidebar** shows the Templates view with the known templates, the variables,
  and the result of the last command.
- **Note events** tells the plugin which notes you open, edit, save, and close.
  It uses them to learn template notes and to find the current note. Events
  carry the path only, never the text.
- **Workspace write** reads the template or the snippets note and writes the
  result into the current note, only while one of its commands runs.

The plugin has no network, clipboard, or process access. Enabling it changes no
note.

## Usage

### Templates

Keep template notes in the templates folder, `templates` by default. Open a
template note once in Denote: the plugin cannot list a folder, so it learns a
template when its note opens. It then remembers the template, also after a
restart, and adds the command **Templates: insert** followed by the name of
the template. A note in a subfolder gets its path as name, such as
`meetings/weekly`.

Open or edit the note that should receive the template, then run the command
from the command palette. The plugin acts on the note you opened or edited
last, apart from templates and the snippets note.

- An empty note becomes the template.
- In a note with text, the template body goes to the end, or to the start with
  the **Insert templates** setting. The text of the note stays as it is.
- Frontmatter keys of the template are added to the note only when the note
  does not have them. Existing keys and their values never change.

### Variables

Templates and snippets can use these variables. They are replaced when the text
is inserted.

- `{{date}}`, `{{time}}`, `{{datetime}}`, and `{{weekday}}`
- `{{tomorrow}}` and `{{yesterday}}`
- `{{date+7d}}` or `{{date-1m}}` to move by days (`d`), weeks (`w`), months
  (`m`), or years (`y`)
- `{{date:DD/MM/YYYY}}` or `{{time:h:mm A}}` for another format
- `{{title}}`, `{{path}}`, and `{{folder}}` of the note that receives the text

Write `\{{date}}` to keep a variable as text. Names the plugin does not know
stay as written.

### Snippets

Create the snippets note, `templates/snippets.md` by default. Each level-two
heading names a snippet, and the text below it is the snippet:

```
## Signature

Kind regards,
Sample Person

## Stamp

Logged on {{date}} at {{time}}
```

The shortcut is the heading in lowercase with hyphens, so these are `signature`
and `stamp`. Type the prefix and the shortcut in a note, such as `;;stamp`,
then run **Templates: expand snippet shortcuts in the current note**. Shortcuts
inside code spans and fenced code stay as they are.

To keep leading spaces or a heading inside a snippet, put the whole snippet in
one fenced code block with the language `snippet`.

## Settings

- **Templates folder**: vault folder with the template notes. Default
  `templates`.
- **Snippets note**: note with the snippets. Default `templates/snippets.md`.
- **Snippet shortcut prefix**: one to eight punctuation characters typed before
  a shortcut. Default `;;`.
- **Insert templates**: at the end or at the start of a note that has text.
- **Date format**: used by `{{date}}`. Default `YYYY-MM-DD`. Tokens: `YYYY`,
  `YY`, `MMMM`, `MMM`, `MM`, `M`, `DD`, `D`, `dddd`, `ddd`.
- **Time format**: used by `{{time}}`. Default `HH:mm`. Tokens: `HH`, `H`,
  `hh`, `h`, `mm`, `m`, `ss`, `s`, `A`.

Put text in square brackets to keep it out of a format, as in
`[Week of] D MMMM`. Month and weekday names are in English.

## Disable behavior

Disabling removes the commands, the Templates view, and the package code. Notes
stay as they are, including text the plugin inserted. The settings and the list
of known templates stay until you choose **Delete saved data** for the plugin.

## Troubleshooting

- **A template has no command.** Open its note once. Check that it is a
  Markdown note inside the templates folder and is not the snippets note. The
  plugin remembers up to 100 templates.
- **"Open or edit the note that should receive the text".** The plugin has not
  seen a note yet, or the last one is a template. Open the note or type in it,
  then run the command again.
- **The text went into another note.** Denote does not tell plugins which tab
  has the focus. The plugin uses the note you opened or edited last. Type in
  the note first when several notes are open.
- **A template was removed from the list.** Its note was moved, renamed, or
  deleted. Open it at the new place to add it again.
- **The note changed on disk.** Save the note or reopen it, then run the
  command again. The plugin never overwrites a newer version.
- **A shortcut was not expanded.** The Templates view lists unknown shortcuts
  after the command. A snippets note can hold 200 snippets of up to 16 KiB each.

The plugin cannot create a note from a template or insert at the cursor. Create
the note first, then insert the template.
