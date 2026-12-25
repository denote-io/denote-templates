import type {
  PluginActivationContext,
  PluginDisposable,
  PluginUserActionContext,
  PluginWorkspaceWriteCapability,
} from "@denote/plugin-sdk";
import { applyTemplate } from "./apply";
import { CurrentNote, isMarkdownPath } from "./currentNote";
import {
  TEMPLATES_STORAGE_KEY,
  TemplateRegistry,
  type KnownTemplate,
} from "./registry";
import { parseSettings, type TemplateSettings } from "./settings";
import { expandSnippets, parseSnippets } from "./snippets";
import type { VariableContext } from "./variables";

const VARIABLE_HELP = [
  "{{date}} {{time}} {{datetime}} {{weekday}}",
  "{{tomorrow}} {{yesterday}} {{date+7d}} {{date-1m}}",
  "{{date:DD/MM/YYYY}} {{time:h:mm A}}",
  "{{title}} {{path}} {{folder}}",
];

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function workspace(action: PluginUserActionContext): PluginWorkspaceWriteCapability {
  const capability = action.capabilities.workspaceWrite;
  if (!capability) {
    throw new Error("Templates needs the Workspace write permission.");
  }
  return capability;
}

export async function activateTemplates(
  context: PluginActivationContext,
  clock: () => Date = () => new Date(),
): Promise<void> {
  const { commands, noteEvents, sidebar } = context.capabilities;
  if (!commands || !noteEvents) {
    throw new Error("Templates needs the Commands and Note events permissions.");
  }
  const settings = parseSettings(await context.settings.getAll());
  const registry = new TemplateRegistry(
    context.pluginId,
    settings.templatesFolder,
    new Set([settings.snippetsFile]),
  );
  registry.restore(await context.storage.get<unknown>(TEMPLATES_STORAGE_KEY));

  const current = new CurrentNote();
  const templateCommands = new Map<string, PluginDisposable>();
  let lastAction = "";
  let view: PluginDisposable | null = null;
  let viewText = "";

  const targetNote = () =>
    current.latest(
      (path) =>
        isMarkdownPath(path) &&
        path !== settings.snippetsFile &&
        !registry.accepts(path),
    );

  const variables = (notePath: string): VariableContext => ({
    now: clock(),
    notePath,
    dateFormat: settings.dateFormat,
    timeFormat: settings.timeFormat,
  });

  const refreshView = () => {
    if (!sidebar) {
      return;
    }
    const text = overview(settings, registry.list(), targetNote(), lastAction);
    if (text === viewText) {
      return;
    }
    viewText = text;
    // The host replaces a view registered again under the same ID, so only the newest handle needs disposing.
    view = sidebar.register({
      id: `${context.pluginId}.overview`,
      title: "Templates",
      content: text,
    });
  };

  const persist = async () => {
    try {
      await context.storage.set(TEMPLATES_STORAGE_KEY, registry.serialize());
    } catch (error) {
      context.logger.error("Could not save the template list.", {
        error: message(error),
      });
    }
  };

  const requireTarget = (): string => {
    const path = targetNote();
    if (path === null) {
      throw new Error(
        "Open or edit the note that should receive the text, then run this command again.",
      );
    }
    return path;
  };

  const forget = async (template: KnownTemplate) => {
    registry.remove(template.path);
    void templateCommands.get(template.path)?.dispose();
    templateCommands.delete(template.path);
    await persist();
  };

  const insert = async (
    template: KnownTemplate,
    action: PluginUserActionContext,
  ) => {
    const files = workspace(action);
    const target = requireTarget();
    let source: string;
    try {
      source = (await files.readText(template.path)).content;
    } catch (error) {
      await forget(template);
      lastAction = `Removed ${template.name}: its note could not be read.`;
      refreshView();
      throw new Error(
        `Template ${template.name} could not be read and was removed from the list. Open ${template.path} to add it again. ${message(error)}`,
      );
    }
    const note = await files.readText(target);
    const next = applyTemplate(note.content, source, {
      placement: settings.placement,
      variables: variables(target),
    });
    if (next === note.content) {
      lastAction = `${template.name} added nothing to ${target}.`;
    } else {
      await files.writeText(target, next, note.version);
      lastAction = `Inserted ${template.name} into ${target}.`;
    }
    refreshView();
  };

  const registerTemplate = (template: KnownTemplate) => {
    templateCommands.set(
      template.path,
      commands.register({
        id: template.commandId,
        title: `Templates: insert ${template.name}`,
        run: (action) => insert(template, action),
      }),
    );
  };

  for (const template of registry.list()) {
    registerTemplate(template);
  }

  context.subscriptions.add(
    commands.register({
      id: `${context.pluginId}.expand-snippets`,
      title: "Templates: expand snippet shortcuts in the current note",
      run: async (action) => {
        const files = workspace(action);
        const target = requireTarget();
        let source: string;
        try {
          source = (await files.readText(settings.snippetsFile)).content;
        } catch (error) {
          throw new Error(
            `The snippets note ${settings.snippetsFile} could not be read. Create it with one level-two heading per snippet. ${message(error)}`,
          );
        }
        const { snippets, notices } = parseSnippets(source);
        for (const notice of notices) {
          context.logger.warn(notice);
        }
        if (snippets.length === 0) {
          throw new Error(
            `${settings.snippetsFile} defines no snippets. Add a level-two heading followed by the snippet text.`,
          );
        }
        const note = await files.readText(target);
        const expansion = expandSnippets(
          note.content,
          snippets,
          settings.snippetPrefix,
          variables(target),
        );
        if (expansion.replaced > 0) {
          await files.writeText(target, expansion.content, note.version);
        }
        const unknown =
          expansion.unknown.length > 0
            ? ` Unknown shortcuts: ${expansion.unknown.join(", ")}.`
            : "";
        lastAction =
          expansion.replaced === 0
            ? `No snippet shortcuts found in ${target}.${unknown}`
            : `Expanded ${expansion.replaced} snippet ${expansion.replaced === 1 ? "shortcut" : "shortcuts"} in ${target}.${unknown}`;
        refreshView();
      },
    }),
  );

  context.subscriptions.add(
    noteEvents.subscribe(async (event) => {
      current.handle(event);
      if (event.kind === "opened" || event.kind === "saved") {
        const template = registry.add(event.path);
        if (template) {
          registerTemplate(template);
          await persist();
        }
      }
      refreshView();
    }),
  );

  context.subscriptions.add({
    dispose: async () => {
      for (const command of templateCommands.values()) {
        await command.dispose();
      }
      templateCommands.clear();
      await view?.dispose();
      view = null;
    },
  });

  refreshView();
}

export function overview(
  settings: TemplateSettings,
  templates: readonly KnownTemplate[],
  target: string | null,
  lastAction: string,
): string {
  const lines = [
    `Templates folder: ${settings.templatesFolder}`,
    `Snippets note: ${settings.snippetsFile}`,
    "",
    `Templates (${templates.length})`,
    ...templates.map((template) => `  ${template.name}`),
    templates.length === 0
      ? "  Open a note in the templates folder once to add it here."
      : '  Run "Templates: insert <name>" from the command palette.',
    "",
    "Snippets",
    `  Type ${settings.snippetPrefix}shortcut in a note, then run`,
    '  "Templates: expand snippet shortcuts in the current note".',
    "",
    "Variables",
    ...VARIABLE_HELP.map((line) => `  ${line}`),
    "",
    `Current note: ${target ?? "none. Open or edit a note first."}`,
  ];
  if (lastAction !== "") {
    lines.push(`Last action: ${lastAction}`);
  }
  return lines.join("\n");
}
