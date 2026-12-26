import { describe, expect, it } from "vitest";
import { parsePluginManifest } from "@denote/plugin-sdk";
import manifest from "../plugin.json";
import plugin from "../src/index";
import { activateTemplates } from "../src/plugin";
import { TEMPLATES_STORAGE_KEY } from "../src/registry";
import { createFakeHost } from "./fakeHost";

const clock = () => new Date(2031, 4, 6, 8, 30);
const EXPAND = "denote.templates.expand-snippets";

function insertCommand(host: ReturnType<typeof createFakeHost>, name: string) {
  const command = [...host.commands.values()].find(
    (entry) => entry.title === `Templates: insert ${name}`,
  );
  if (!command) {
    throw new Error(`No command for ${name}`);
  }
  return command.id;
}

describe("Templates", () => {
  it("declares a valid manifest and exports it", () => {
    expect(parsePluginManifest(manifest).id).toBe("denote.templates");
    expect(plugin.manifest.permissions.map((entry) => entry.capability)).toEqual([
      "commands",
      "sidebar",
      "note-events",
      "workspace-write",
    ]);
  });

  it("changes nothing in the vault on activation", async () => {
    const files = { "templates/meeting.md": "## Agenda\n", "Inbox.md": "Text\n" };
    const host = createFakeHost({}, files);
    await activateTemplates(host.context, clock);
    expect(Object.fromEntries(host.files)).toEqual(files);
    expect([...host.commands.keys()]).toEqual([EXPAND]);
    expect(host.sidebar.get("denote.templates.overview")?.content).toContain(
      "Open a note in the templates folder once to add it here.",
    );
  });

  it("learns a template when its note is opened and inserts it into the current note", async () => {
    const host = createFakeHost(
      {},
      {
        "templates/meeting.md": "---\ntype: meeting\n---\n## Agenda for {{title}}\n",
        "Meetings/Review.md": "Intro.\n",
      },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "Meetings/Review.md", kind: "opened" });
    await host.emit({ path: "templates/meeting.md", kind: "opened" });

    expect(host.storage.get(TEMPLATES_STORAGE_KEY)).toEqual(["templates/meeting.md"]);
    await host.run(insertCommand(host, "meeting"));

    expect(host.files.get("Meetings/Review.md")).toBe(
      "---\ntype: meeting\n---\nIntro.\n\n## Agenda for Review\n",
    );
    expect(host.files.get("templates/meeting.md")).toContain("{{title}}");
    expect(host.sidebar.get("denote.templates.overview")?.content).toContain(
      "Last action: Inserted meeting into Meetings/Review.md.",
    );
  });

  it("restores known templates and honors the placement setting", async () => {
    const host = createFakeHost(
      { templatesFolder: "/Library/Forms/", placement: "start" },
      { "Library/Forms/daily/log.md": "Top\n", "Journal.md": "Existing.\n" },
      { [TEMPLATES_STORAGE_KEY]: ["Library/Forms/daily/log.md", "Elsewhere.md", 7] },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "Journal.md", kind: "changed" });
    await host.run(insertCommand(host, "daily/log"));
    expect(host.files.get("Journal.md")).toBe("Top\n\nExisting.\n");
  });

  it("never targets a template or the snippets note", async () => {
    const host = createFakeHost(
      {},
      { "templates/meeting.md": "Body\n", "templates/snippets.md": "## A\nb\n" },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "templates/meeting.md", kind: "opened" });
    await host.emit({ path: "templates/snippets.md", kind: "opened" });
    await host.emit({ path: "diagram.svg", kind: "opened" });
    await expect(host.run(insertCommand(host, "meeting"))).rejects.toThrow(
      "Open or edit the note that should receive the text",
    );
    expect([...host.commands.values()].map((command) => command.title)).not.toContain(
      "Templates: insert snippets",
    );
  });

  it("falls back to the previous note when the current one closes", async () => {
    const host = createFakeHost(
      {},
      { "templates/t.md": "T\n", "One.md": "1\n", "Two.md": "2\n" },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "templates/t.md", kind: "opened" });
    await host.emit({ path: "One.md", kind: "opened" });
    await host.emit({ path: "Two.md", kind: "opened" });
    await host.emit({ path: "Two.md", kind: "closed" });
    await host.run(insertCommand(host, "t"));
    expect(host.files.get("One.md")).toBe("1\n\nT\n");
    expect(host.files.get("Two.md")).toBe("2\n");
  });

  it("forgets a template whose note is gone", async () => {
    const host = createFakeHost(
      {},
      { "Inbox.md": "Text\n" },
      { [TEMPLATES_STORAGE_KEY]: ["templates/gone.md"] },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "Inbox.md", kind: "opened" });
    await expect(host.run(insertCommand(host, "gone"))).rejects.toThrow(
      "Template gone could not be read and was removed from the list.",
    );
    expect(host.storage.get(TEMPLATES_STORAGE_KEY)).toEqual([]);
    expect([...host.commands.keys()]).toEqual([EXPAND]);
    expect(host.files.get("Inbox.md")).toBe("Text\n");
  });

  it("expands snippet shortcuts in the current note", async () => {
    const host = createFakeHost(
      { snippetPrefix: "::" },
      {
        "templates/snippets.md": "## Stamp\nLogged {{date}}\n",
        "Inbox.md": "Start ::stamp and ::missing.\n",
      },
    );
    await activateTemplates(host.context, clock);
    await host.emit({ path: "Inbox.md", kind: "opened" });
    await host.run(EXPAND);
    expect(host.files.get("Inbox.md")).toBe("Start Logged 2031-05-06 and ::missing.\n");
    expect(host.sidebar.get("denote.templates.overview")?.content).toContain(
      "Expanded 1 snippet shortcut in Inbox.md. Unknown shortcuts: missing.",
    );
  });

  it("explains a missing or empty snippets note", async () => {
    const host = createFakeHost({}, { "Inbox.md": "Text\n" });
    await activateTemplates(host.context, clock);
    await host.emit({ path: "Inbox.md", kind: "opened" });
    await expect(host.run(EXPAND)).rejects.toThrow(
      "The snippets note templates/snippets.md could not be read.",
    );
    host.files.set("templates/snippets.md", "# Nothing here\n");
    await expect(host.run(EXPAND)).rejects.toThrow("defines no snippets");
    expect(host.files.get("Inbox.md")).toBe("Text\n");
  });

  it("rejects settings that leave the vault or break shortcuts", async () => {
    await expect(
      activateTemplates(createFakeHost({ templatesFolder: "../outside" }).context),
    ).rejects.toThrow("Templates folder must stay inside the vault");
    await expect(
      activateTemplates(createFakeHost({ templatesFolder: "./" }).context),
    ).rejects.toThrow("Templates folder must name a folder inside the vault");
    await expect(
      activateTemplates(createFakeHost({ snippetPrefix: "x " }).context),
    ).rejects.toThrow("Snippet shortcut prefix must be");
  });

  it("works without the sidebar permission and cleans up on disposal", async () => {
    const host = createFakeHost({}, { "templates/t.md": "T\n" });
    const { sidebar: _sidebar, ...capabilities } = host.context.capabilities;
    await activateTemplates({ ...host.context, capabilities }, clock);
    await host.emit({ path: "templates/t.md", kind: "opened" });
    expect(host.sidebar.size).toBe(0);
    expect(host.commands.size).toBe(2);

    const full = createFakeHost({}, { "templates/t.md": "T\n" });
    await activateTemplates(full.context, clock);
    await full.emit({ path: "templates/t.md", kind: "opened" });
    await full.dispose();
    expect(full.commands.size).toBe(0);
    expect(full.sidebar.size).toBe(0);
  });

  it("requires its core permissions", async () => {
    const host = createFakeHost();
    await expect(
      activateTemplates({ ...host.context, capabilities: {} }),
    ).rejects.toThrow("Templates needs the Commands and Note events permissions.");
  });
});
