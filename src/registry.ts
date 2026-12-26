import { isMarkdownPath } from "./currentNote";

export const MAX_TEMPLATES = 100;
export const TEMPLATES_STORAGE_KEY = "templates.v1";

export interface KnownTemplate {
  path: string;
  /** Path below the templates folder, without the extension. */
  name: string;
  commandId: string;
}

/** FNV-1a, used only to keep command IDs unique and stable. */
function hash(value: string): string {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 0x01000193);
  }
  return (result >>> 0).toString(16).padStart(8, "0");
}

export function templateName(path: string, folder: string): string | null {
  if (!isMarkdownPath(path)) {
    return null;
  }
  const prefix = `${folder}/`;
  if (!path.startsWith(prefix) || path.length === prefix.length) {
    return null;
  }
  return path.slice(prefix.length).replace(/\.(md|markdown)$/i, "");
}

/**
 * The templates the plugin has seen. A plugin cannot list a folder, so a
 * template becomes known when its note is opened.
 */
export class TemplateRegistry {
  private readonly templates = new Map<string, KnownTemplate>();

  constructor(
    private readonly pluginId: string,
    private readonly folder: string,
    private readonly excluded: ReadonlySet<string>,
  ) {}

  restore(value: unknown): void {
    if (!Array.isArray(value)) {
      return;
    }
    for (const path of value) {
      if (typeof path === "string") {
        this.add(path);
      }
    }
  }

  accepts(path: string): boolean {
    return !this.excluded.has(path) && templateName(path, this.folder) !== null;
  }

  add(path: string): KnownTemplate | null {
    if (
      this.templates.has(path) ||
      this.templates.size >= MAX_TEMPLATES ||
      !this.accepts(path)
    ) {
      return null;
    }
    const template: KnownTemplate = {
      path,
      name: templateName(path, this.folder) ?? path,
      commandId: `${this.pluginId}.insert.${hash(path)}`,
    };
    this.templates.set(path, template);
    return template;
  }

  remove(path: string): boolean {
    return this.templates.delete(path);
  }

  list(): KnownTemplate[] {
    return [...this.templates.values()].sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }

  serialize(): string[] {
    return [...this.templates.keys()];
  }
}
