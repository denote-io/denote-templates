import { describe, expect, it } from "vitest";
import { applyTemplate } from "../src/apply";
import { mergeFrontmatter, splitFrontmatter } from "../src/frontmatter";

const options = {
  placement: "end" as const,
  variables: {
    now: new Date(2031, 4, 6, 8, 30),
    notePath: "Meetings/Review.md",
    dateFormat: "YYYY-MM-DD",
    timeFormat: "HH:mm",
  },
};

describe("splitFrontmatter", () => {
  it("separates leading YAML from the body", () => {
    expect(splitFrontmatter("---\ntags: [a]\n---\n# Title\n")).toEqual({
      frontmatter: "tags: [a]",
      body: "# Title\n",
    });
  });

  it("treats an unclosed or late block as body", () => {
    expect(splitFrontmatter("---\ntags: [a]\n# Title\n").frontmatter).toBeNull();
    expect(splitFrontmatter("Intro\n---\nkey: 1\n---\n").frontmatter).toBeNull();
  });
});

describe("mergeFrontmatter", () => {
  it("adds only the keys the note lacks, with their nested lines", () => {
    expect(
      mergeFrontmatter(
        "title: Mine\ntags:\n  - kept",
        "title: Template\ntags:\n  - dropped\nattendees:\n  - one\n  - two\nstatus: draft",
      ),
    ).toBe("title: Mine\ntags:\n  - kept\nattendees:\n  - one\n  - two\nstatus: draft");
  });

  it("returns the other side when one is missing", () => {
    expect(mergeFrontmatter(null, "status: draft")).toBe("status: draft");
    expect(mergeFrontmatter("status: done", null)).toBe("status: done");
    expect(mergeFrontmatter(null, null)).toBeNull();
  });

  it("matches quoted keys", () => {
    expect(mergeFrontmatter('"due date": 1', "due date: 2\nowner: x")).toBe(
      '"due date": 1\nowner: x',
    );
  });
});

describe("applyTemplate", () => {
  it("turns an empty note into the expanded template", () => {
    expect(
      applyTemplate(
        "",
        "---\ndate: {{date}}\n---\n# {{title}}\n\n## Notes\n",
        options,
      ),
    ).toBe("---\ndate: 2031-05-06\n---\n# Review\n\n## Notes\n");
  });

  it("appends the body and keeps the note's own text and frontmatter", () => {
    expect(
      applyTemplate(
        "---\ndate: 2030-01-01\n---\nExisting line.\n",
        "---\ndate: {{date}}\ntype: meeting\n---\n## Agenda\n\n- \n",
        options,
      ),
    ).toBe(
      "---\ndate: 2030-01-01\ntype: meeting\n---\nExisting line.\n\n## Agenda\n\n- \n",
    );
  });

  it("can insert at the start of the body", () => {
    expect(
      applyTemplate("---\na: 1\n---\n\nExisting.\n", "## Top", {
        ...options,
        placement: "start",
      }),
    ).toBe("---\na: 1\n---\n## Top\n\nExisting.\n");
  });

  it("adds frontmatter to a note that has none", () => {
    expect(applyTemplate("Existing.\n", "---\ntype: log\n---\nEntry", options)).toBe(
      "---\ntype: log\n---\nExisting.\n\nEntry\n",
    );
  });

  it("keeps Windows line endings", () => {
    expect(applyTemplate("One\r\nTwo\r\n", "Three\nFour\n", options)).toBe(
      "One\r\nTwo\r\n\r\nThree\r\nFour\r\n",
    );
  });

  it("changes nothing for an empty template", () => {
    expect(applyTemplate("Existing.\n", "\n\n", options)).toBe("Existing.\n");
  });
});
