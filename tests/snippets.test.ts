import { describe, expect, it } from "vitest";
import {
  MAX_SNIPPETS,
  expandSnippets,
  parseSnippets,
  snippetShortcut,
} from "../src/snippets";

const variables = {
  now: new Date(2031, 4, 6, 8, 30),
  notePath: "Inbox.md",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "HH:mm",
};

describe("snippetShortcut", () => {
  it("builds a lowercase shortcut from a heading", () => {
    expect(snippetShortcut("Email Signature")).toBe("email-signature");
    expect(snippetShortcut("  Café: reply!  ")).toBe("cafe-reply");
    expect(snippetShortcut("***")).toBe("");
  });
});

describe("parseSnippets", () => {
  it("reads one snippet per level-two heading", () => {
    const { snippets, notices } = parseSnippets(
      [
        "---",
        "type: snippets",
        "---",
        "# Snippets",
        "",
        "Ignored intro.",
        "",
        "## Signature",
        "",
        "Kind regards,",
        "Sample Person",
        "",
        "### Kept subheading",
        "",
        "## Stamp ##",
        "Logged {{date}}",
        "",
        "# Other section",
        "Ignored.",
      ].join("\n"),
    );
    expect(notices).toEqual([]);
    expect(snippets).toEqual([
      {
        shortcut: "signature",
        title: "Signature",
        body: "Kind regards,\nSample Person\n\n### Kept subheading",
      },
      { shortcut: "stamp", title: "Stamp", body: "Logged {{date}}" },
    ]);
  });

  it("uses the content of a single snippet fence exactly", () => {
    const { snippets } = parseSnippets(
      "## Table\n\n```snippet\n  | A | B |\n\n## not a heading\n```\n",
    );
    expect(snippets[0]?.body).toBe("  | A | B |\n\n## not a heading");
  });

  it("keeps other fenced code as part of the body", () => {
    const { snippets } = parseSnippets("## Code\n```js\n## x\n```\n");
    expect(snippets[0]?.body).toBe("```js\n## x\n```");
  });

  it("reports skipped snippets", () => {
    const { snippets, notices } = parseSnippets(
      "## One\na\n## one\nb\n## Empty\n\n## ???\nc\n",
    );
    expect(snippets.map((snippet) => snippet.shortcut)).toEqual(["one"]);
    expect(notices).toEqual([
      '"one" repeats the shortcut one and was skipped.',
      '"Empty" is empty and was skipped.',
      '"???" has no letters or digits to use as a shortcut.',
    ]);
  });

  it("caps the number of snippets", () => {
    const source = Array.from(
      { length: MAX_SNIPPETS + 2 },
      (_, index) => `## Item ${index}\ntext ${index}`,
    ).join("\n");
    const { snippets, notices } = parseSnippets(source);
    expect(snippets).toHaveLength(MAX_SNIPPETS);
    expect(notices).toEqual([`Only the first ${MAX_SNIPPETS} snippets are used.`]);
  });
});

describe("expandSnippets", () => {
  const snippets = [
    { shortcut: "sig", title: "Sig", body: "Regards,\nSample" },
    { shortcut: "signature-long", title: "Signature long", body: "LONG" },
    { shortcut: "stamp", title: "Stamp", body: "Logged {{date}}" },
  ];

  it("replaces known shortcuts and expands their variables", () => {
    const result = expandSnippets(
      "Hello ;;stamp.\n\n;;sig\n;;SIG!",
      snippets,
      ";;",
      variables,
    );
    expect(result).toEqual({
      content: "Hello Logged 2031-05-06.\n\nRegards,\nSample\nRegards,\nSample!",
      replaced: 3,
      unknown: [],
    });
  });

  it("matches the whole shortcut, not a shorter one", () => {
    const result = expandSnippets(";;signature-long ;;sigx", snippets, ";;", variables);
    expect(result.content).toBe("LONG ;;sigx");
    expect(result.replaced).toBe(1);
    expect(result.unknown).toEqual(["sigx"]);
  });

  it("leaves code spans and fenced code untouched", () => {
    const note = "Use `;;sig` here.\n```\n;;sig\n```\n~~~md\n;;sig\n~~~\n;;sig";
    const result = expandSnippets(note, snippets, ";;", variables);
    expect(result.content).toBe(
      "Use `;;sig` here.\n```\n;;sig\n```\n~~~md\n;;sig\n~~~\nRegards,\nSample",
    );
    expect(result.replaced).toBe(1);
  });

  it("keeps Windows line endings and supports another prefix", () => {
    const result = expandSnippets("a\r\n!sig\r\n", snippets, "!", variables);
    expect(result.content).toBe("a\r\nRegards,\r\nSample\r\n");
  });
});
