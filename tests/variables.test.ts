import { describe, expect, it } from "vitest";
import {
  expandVariables,
  formatDate,
  noteFolder,
  noteTitle,
  shiftDate,
  type VariableContext,
} from "../src/variables";

const context: VariableContext = {
  now: new Date(2031, 0, 31, 9, 5, 7),
  notePath: "Projects/Alpha/Kickoff.md",
  dateFormat: "YYYY-MM-DD",
  timeFormat: "HH:mm",
};

describe("formatDate", () => {
  it("formats every token", () => {
    const date = new Date(2031, 2, 4, 15, 6, 9);
    expect(formatDate(date, "YYYY YY MMMM MMM MM M DD D")).toBe(
      "2031 31 March Mar 03 3 04 4",
    );
    expect(formatDate(date, "dddd ddd HH H hh h mm m ss s A")).toBe(
      "Tuesday Tue 15 15 03 3 06 6 09 9 PM",
    );
  });

  it("keeps bracketed text literal", () => {
    expect(formatDate(new Date(2031, 0, 2), "[Day] D [of] MMMM")).toBe(
      "Day 2 of January",
    );
  });

  it("shows midnight and noon on a twelve-hour clock", () => {
    expect(formatDate(new Date(2031, 0, 1, 0, 0), "h A")).toBe("12 AM");
    expect(formatDate(new Date(2031, 0, 1, 12, 0), "h A")).toBe("12 PM");
  });
});

describe("shiftDate", () => {
  it("moves by days and weeks across month ends", () => {
    expect(formatDate(shiftDate(context.now, 1, "d"), "YYYY-MM-DD")).toBe("2031-02-01");
    expect(formatDate(shiftDate(context.now, -1, "w"), "YYYY-MM-DD")).toBe("2031-01-24");
  });

  it("clamps month and year shifts to the last day of the month", () => {
    expect(formatDate(shiftDate(context.now, 1, "m"), "YYYY-MM-DD")).toBe("2031-02-28");
    expect(
      formatDate(shiftDate(new Date(2032, 1, 29), 1, "y"), "YYYY-MM-DD"),
    ).toBe("2033-02-28");
  });
});

describe("note names", () => {
  it("derives the title and folder from a path", () => {
    expect(noteTitle("Projects/Alpha/Kickoff.md")).toBe("Kickoff");
    expect(noteTitle("Inbox.markdown")).toBe("Inbox");
    expect(noteFolder("Projects/Alpha/Kickoff.md")).toBe("Projects/Alpha");
    expect(noteFolder("Inbox.md")).toBe("");
  });
});

describe("expandVariables", () => {
  it("replaces date, time, and note variables", () => {
    expect(
      expandVariables(
        "{{date}} {{time}} {{datetime}} {{weekday}} | {{title}} | {{path}} | {{folder}}",
        context,
      ),
    ).toBe(
      "2031-01-31 09:05 2031-01-31 09:05 Friday | Kickoff | Projects/Alpha/Kickoff.md | Projects/Alpha",
    );
  });

  it("supports relative dates and custom formats", () => {
    expect(
      expandVariables(
        "{{tomorrow}} {{yesterday}} {{date+7d}} {{date-1m:DD/MM/YYYY}} {{time:h:mm A}} {{ date : D MMM }}",
        context,
      ),
    ).toBe("2031-02-01 2031-01-30 2031-02-07 31/12/2030 9:05 AM 31 Jan");
  });

  it("leaves unknown or malformed variables as written", () => {
    const text = "{{cursor}} {{title:upper}} {{folder+1d}} {{ }} {date}";
    expect(expandVariables(text, context)).toBe(text);
  });

  it("keeps an escaped variable literal", () => {
    expect(expandVariables("\\{{date}} and {{date}}", context)).toBe(
      "{{date}} and 2031-01-31",
    );
  });
});
