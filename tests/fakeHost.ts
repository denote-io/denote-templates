import type {
  PluginActivationContext,
  PluginCommand,
  PluginDisposable,
  PluginNoteEvent,
  PluginSidebarView,
  PluginUserActionContext,
} from "@denote/plugin-sdk";

export interface FakeHost {
  context: PluginActivationContext;
  files: Map<string, string>;
  storage: Map<string, unknown>;
  commands: Map<string, PluginCommand>;
  sidebar: Map<string, PluginSidebarView>;
  logs: string[];
  emit: (event: PluginNoteEvent) => Promise<void>;
  run: (commandId: string) => Promise<void>;
  dispose: () => Promise<void>;
}

function version(content: string): string {
  let hash = 0;
  for (let index = 0; index < content.length; index += 1) {
    hash = (Math.imul(hash, 31) + content.charCodeAt(index)) | 0;
  }
  return `v${hash}`;
}

/** An in-memory stand-in for the Denote plugin host. */
export function createFakeHost(
  settings: Record<string, unknown> = {},
  files: Record<string, string> = {},
  stored: Record<string, unknown> = {},
): FakeHost {
  const vault = new Map(Object.entries(files));
  const storage = new Map(Object.entries(stored));
  const commands = new Map<string, PluginCommand>();
  const sidebar = new Map<string, PluginSidebarView>();
  const listeners = new Set<(event: PluginNoteEvent) => void | Promise<void>>();
  const disposables: PluginDisposable[] = [];
  const logs: string[] = [];
  const log = (level: string) => (text: string) => {
    logs.push(`${level}: ${text}`);
  };

  const readText = async (path: string) => {
    const content = vault.get(path);
    if (content === undefined) {
      throw new Error(`${path} does not exist`);
    }
    return { content, version: version(content) };
  };
  const action: PluginUserActionContext = {
    capabilities: {
      workspaceWrite: {
        readText,
        writeText: async (path, content, expected) => {
          const current = await readText(path);
          if (current.version !== expected) {
            throw new Error(`${path} changed on disk. Reopen it before saving.`);
          }
          vault.set(path, content);
        },
      },
    },
  };

  const context: PluginActivationContext = {
    pluginId: "denote.templates",
    logger: {
      debug: log("debug"),
      info: log("info"),
      warn: log("warn"),
      error: log("error"),
    },
    storage: {
      get: async <T>(key: string) => (storage.get(key) as T | undefined) ?? null,
      set: async (key, value) => {
        storage.set(key, value);
      },
      delete: async (key) => {
        storage.delete(key);
      },
      clear: async () => {
        storage.clear();
      },
    },
    settings: { getAll: async () => settings },
    capabilities: {
      commands: {
        register: (command) => {
          if (commands.has(command.id)) {
            throw new Error(`Duplicate command ${command.id}`);
          }
          commands.set(command.id, command);
          return { dispose: () => void commands.delete(command.id) };
        },
      },
      sidebar: {
        register: (view) => {
          sidebar.set(view.id, view);
          return { dispose: () => void sidebar.delete(view.id) };
        },
      },
      noteEvents: {
        subscribe: (listener) => {
          listeners.add(listener);
          return { dispose: () => void listeners.delete(listener) };
        },
      },
    },
    subscriptions: { add: (disposable) => void disposables.push(disposable) },
  };

  return {
    context,
    files: vault,
    storage,
    commands,
    sidebar,
    logs,
    emit: async (event) => {
      for (const listener of listeners) {
        await listener(event);
      }
    },
    run: async (commandId) => {
      const command = commands.get(commandId);
      if (!command) {
        throw new Error(`Unknown command ${commandId}`);
      }
      await command.run(action);
    },
    dispose: async () => {
      for (const disposable of disposables.reverse()) {
        await disposable.dispose();
      }
    },
  };
}
