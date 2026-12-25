import { expandVariables, type VariableContext } from "./variables";

export const MAX_SNIPPETS = 200;
export const MAX_SNIPPET_LENGTH = 16 * 1024;

export interface Snippet {
  /** Lowercase shortcut typed after the prefix, such as `sig` in `;;sig`. */
  shortcut: string;
  title: string;
  body: string;
}

export interface SnippetParseResult {
  snippets: Snippet[];
  notices: string[];
}

const HEADING = /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;

export function snippetShortcut(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Reads snippets from a note: every level-two heading names a snippet and the
 * text below it, up to the next level-one or level-two heading, is its body.
 * A body that is one fenced block marked `snippet` uses the block's content,
 * which keeps leading whitespace and blank lines exact.
 */
export function parseSnippets(source: string): SnippetParseResult {
  const snippets: Snippet[] = [];
  const notices: string[] = [];
  const seen = new Set<string>();
  let title: string | null = null;
  let lines: string[] = [];
  let fence: string | null = null;

  const finish = () => {
    if (title === null) {
      return;
    }
    const shortcut = snippetShortcut(title);
    const body = snippetBody(lines);
    if (shortcut === "") {
      notices.push(`"${title}" has no letters or digits to use as a shortcut.`);
    } else if (seen.has(shortcut)) {
      notices.push(`"${title}" repeats the shortcut ${shortcut} and was skipped.`);
    } else if (body === "") {
      notices.push(`"${title}" is empty and was skipped.`);
    } else if (body.length > MAX_SNIPPET_LENGTH) {
      notices.push(`"${title}" is longer than 16 KiB and was skipped.`);
    } else if (snippets.length >= MAX_SNIPPETS) {
      notices.push(`Only the first ${MAX_SNIPPETS} snippets are used.`);
    } else {
      seen.add(shortcut);
      snippets.push({ shortcut, title, body });
    }
    title = null;
    lines = [];
  };

  for (const line of source.replace(/\r\n/g, "\n").split("\n")) {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1] ?? "";
      if (fence === null) {
        fence = marker;
      } else if (
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        (fenceMatch[2] ?? "").trim() === ""
      ) {
        fence = null;
      }
    }
    const heading = fence === null && !fenceMatch ? HEADING.exec(line) : null;
    const level = heading?.[1]?.length ?? 0;
    if (heading && level <= 2) {
      finish();
      title = level === 2 ? (heading[2] ?? "").trim() : null;
      continue;
    }
    if (title !== null) {
      lines.push(line);
    }
  }
  finish();
  return { snippets, notices: [...new Set(notices)] };
}

function snippetBody(lines: string[]): string {
  const trimmed = [...lines];
  while (trimmed.length > 0 && trimmed[0]?.trim() === "") {
    trimmed.shift();
  }
  while (trimmed.length > 0 && trimmed.at(-1)?.trim() === "") {
    trimmed.pop();
  }
  const open = FENCE.exec(trimmed[0] ?? "");
  const close = FENCE.exec(trimmed.at(-1) ?? "");
  if (
    trimmed.length >= 2 &&
    open &&
    close &&
    (open[2] ?? "").trim() === "snippet" &&
    close[1] === open[1] &&
    (close[2] ?? "").trim() === "" &&
    !trimmed.slice(1, -1).some((line) => FENCE.exec(line)?.[1] === open[1])
  ) {
    return trimmed.slice(1, -1).join("\n");
  }
  return trimmed.join("\n");
}

export interface SnippetExpansion {
  content: string;
  replaced: number;
  unknown: string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replaces `<prefix><shortcut>` with the snippet body. Code spans and fenced
 * code are left alone, so documentation about shortcuts stays as written.
 */
export function expandSnippets(
  note: string,
  snippets: readonly Snippet[],
  prefix: string,
  variables: VariableContext,
): SnippetExpansion {
  const byShortcut = new Map(snippets.map((snippet) => [snippet.shortcut, snippet]));
  const trigger = new RegExp(
    `${escapeRegExp(prefix)}([A-Za-z0-9]+(?:-[A-Za-z0-9]+)*)(?![A-Za-z0-9])`,
    "g",
  );
  const ending = note.includes("\r\n") ? "\r\n" : "\n";
  let replaced = 0;
  const unknown = new Set<string>();
  let fence: string | null = null;

  const expandText = (text: string) =>
    text.replace(trigger, (match: string, name: string) => {
      const snippet = byShortcut.get(name.toLowerCase());
      if (!snippet) {
        unknown.add(name.toLowerCase());
        return match;
      }
      replaced += 1;
      return expandVariables(snippet.body, variables).replace(/\n/g, ending);
    });

  const lines = note.split(ending).map((line) => {
    const fenceMatch = FENCE.exec(line);
    if (fenceMatch) {
      const marker = fenceMatch[1] ?? "";
      if (fence === null) {
        fence = marker;
      } else if (
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        (fenceMatch[2] ?? "").trim() === ""
      ) {
        fence = null;
      }
      return line;
    }
    if (fence !== null || !line.includes(prefix)) {
      return line;
    }
    return line
      .split(/(`+[^`]*`+)/)
      .map((part, index) => (index % 2 === 1 ? part : expandText(part)))
      .join("");
  });
  return { content: lines.join(ending), replaced, unknown: [...unknown].sort() };
}
