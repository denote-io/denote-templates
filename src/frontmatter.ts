export interface SplitNote {
  /** Lines between the delimiters, without the delimiters. */
  frontmatter: string | null;
  body: string;
}

const OPENING = /^---[ \t]*\r?\n/;
const TOP_LEVEL_KEY = /^([^\s#:"'][^:]*|"[^"]*"|'[^']*'):(\s|$)/;

export function lineEnding(text: string): "\n" | "\r\n" {
  const index = text.indexOf("\n");
  return index > 0 && text[index - 1] === "\r" ? "\r\n" : "\n";
}

export function withLineEnding(text: string, ending: "\n" | "\r\n"): string {
  const normalized = text.replace(/\r\n/g, "\n");
  return ending === "\n" ? normalized : normalized.replace(/\n/g, "\r\n");
}

/** Splits leading YAML frontmatter from a note. Works on `\n` line endings. */
export function splitFrontmatter(source: string): SplitNote {
  if (!OPENING.test(source)) {
    return { frontmatter: null, body: source };
  }
  const lines = source.split("\n");
  for (let index = 1; index < lines.length; index += 1) {
    const line = lines[index]?.trimEnd();
    if (line === "---" || line === "...") {
      return {
        frontmatter: lines.slice(1, index).join("\n"),
        body: lines.slice(index + 1).join("\n"),
      };
    }
  }
  return { frontmatter: null, body: source };
}

interface FrontmatterBlock {
  key: string | null;
  lines: string[];
}

function blocks(frontmatter: string): FrontmatterBlock[] {
  const result: FrontmatterBlock[] = [];
  let pending: string[] = [];
  for (const line of frontmatter.split("\n")) {
    const match = TOP_LEVEL_KEY.exec(line);
    if (match) {
      result.push({ key: unquote(match[1] ?? ""), lines: [...pending, line] });
      pending = [];
      continue;
    }
    const indented = /^\s+\S/.test(line) || /^- /.test(line);
    const last = result.at(-1);
    if (indented && last && pending.length === 0) {
      last.lines.push(line);
    } else {
      pending.push(line);
    }
  }
  if (pending.some((line) => line.trim() !== "")) {
    result.push({ key: null, lines: pending });
  }
  return result;
}

function unquote(key: string): string {
  const trimmed = key.trim();
  return /^(".*"|'.*')$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed;
}

/**
 * Adds the template's top-level keys that the note does not define yet. The
 * note's own frontmatter is never rewritten.
 */
export function mergeFrontmatter(
  note: string | null,
  template: string | null,
): string | null {
  if (template === null || template.trim() === "") {
    return note;
  }
  if (note === null || note.trim() === "") {
    return template;
  }
  const existing = new Set(
    blocks(note).flatMap((block) => (block.key === null ? [] : [block.key])),
  );
  const additions = blocks(template)
    .filter((block) => block.key !== null && !existing.has(block.key))
    .flatMap((block) => block.lines.filter((line) => line.trim() !== ""));
  if (additions.length === 0) {
    return note;
  }
  return `${note.replace(/\n+$/, "")}\n${additions.join("\n")}`;
}

export function joinNote(frontmatter: string | null, body: string): string {
  return frontmatter === null ? body : `---\n${frontmatter}\n---\n${body}`;
}
