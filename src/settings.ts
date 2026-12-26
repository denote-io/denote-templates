import type { Placement } from "./apply";

export interface TemplateSettings {
  templatesFolder: string;
  snippetsFile: string;
  snippetPrefix: string;
  placement: Placement;
  dateFormat: string;
  timeFormat: string;
}

export const DEFAULT_SETTINGS: TemplateSettings = {
  templatesFolder: "templates",
  snippetsFile: "templates/snippets.md",
  snippetPrefix: ";;",
  placement: "end",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "HH:mm",
};

/** Vault-relative path with forward slashes and no leading, trailing, or dot segments. */
function normalizeVaultPath(value: string): string {
  return value
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== ".")
    .join("/");
}

function text(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : fallback;
}

export function parseSettings(values: Record<string, unknown>): TemplateSettings {
  const templatesFolder = normalizeVaultPath(
    text(values.templatesFolder, DEFAULT_SETTINGS.templatesFolder),
  );
  if (templatesFolder === "") {
    throw new Error(
      "Templates folder must name a folder inside the vault, such as templates.",
    );
  }
  const snippetsFile = normalizeVaultPath(
    text(values.snippetsFile, DEFAULT_SETTINGS.snippetsFile),
  );
  for (const [name, path] of [
    ["Templates folder", templatesFolder],
    ["Snippets note", snippetsFile],
  ] as const) {
    if (path.split("/").includes("..")) {
      throw new Error(`${name} must stay inside the vault: remove ".." from ${path}.`);
    }
  }
  const snippetPrefix = text(values.snippetPrefix, DEFAULT_SETTINGS.snippetPrefix);
  if (/[\s`A-Za-z0-9]/.test(snippetPrefix) || snippetPrefix.length > 8) {
    throw new Error(
      "Snippet shortcut prefix must be 1 to 8 punctuation characters without spaces, letters, digits, or backticks.",
    );
  }
  return {
    templatesFolder,
    snippetsFile,
    snippetPrefix,
    placement: values.placement === "start" ? "start" : "end",
    dateFormat: text(values.dateFormat, DEFAULT_SETTINGS.dateFormat),
    timeFormat: text(values.timeFormat, DEFAULT_SETTINGS.timeFormat),
  };
}
