import {
  joinNote,
  lineEnding,
  mergeFrontmatter,
  splitFrontmatter,
  withLineEnding,
} from "./frontmatter";
import { expandVariables, type VariableContext } from "./variables";

export type Placement = "end" | "start";

export interface ApplyOptions {
  placement: Placement;
  variables: VariableContext;
}

/**
 * Returns the note with the template inserted. An empty note becomes the
 * template; otherwise the template body goes at the chosen end of the body
 * and only frontmatter keys the note lacks are added.
 */
export function applyTemplate(
  note: string,
  template: string,
  options: ApplyOptions,
): string {
  const ending = note === "" ? lineEnding(template) : lineEnding(note);
  const target = splitFrontmatter(withLineEnding(note, "\n"));
  const source = splitFrontmatter(
    expandVariables(withLineEnding(template, "\n"), options.variables),
  );
  const frontmatter = mergeFrontmatter(target.frontmatter, source.frontmatter);
  const body = combineBodies(target.body, source.body, options.placement);
  return withLineEnding(joinNote(frontmatter, body), ending);
}

function combineBodies(
  note: string,
  template: string,
  placement: Placement,
): string {
  const insertion = template.replace(/^\n+/, "").replace(/\n+$/, "");
  if (note.trim() === "") {
    return insertion === "" ? note : `${insertion}\n`;
  }
  if (insertion === "") {
    return note;
  }
  if (placement === "start") {
    return `${insertion}\n\n${note.replace(/^\n+/, "")}`;
  }
  return `${note.replace(/\n+$/, "")}\n\n${insertion}\n`;
}
