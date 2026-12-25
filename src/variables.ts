const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const FORMAT_TOKEN =
  /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A/g;

const VARIABLE =
  /(\\?)\{\{\s*([a-z]+)\s*(?:([+-])\s*(\d{1,4})\s*([dwmy]))?\s*(?::([^}]*))?\}\}/g;

export interface VariableContext {
  now: Date;
  notePath: string;
  dateFormat: string;
  timeFormat: string;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDate(date: Date, format: string): string {
  return format.replace(FORMAT_TOKEN, (token, literal: string | undefined) => {
    if (literal !== undefined) {
      return literal;
    }
    const hours = date.getHours();
    switch (token) {
      case "YYYY":
        return String(date.getFullYear()).padStart(4, "0");
      case "YY":
        return pad(date.getFullYear() % 100);
      case "MMMM":
        return MONTHS[date.getMonth()] ?? "";
      case "MMM":
        return (MONTHS[date.getMonth()] ?? "").slice(0, 3);
      case "MM":
        return pad(date.getMonth() + 1);
      case "M":
        return String(date.getMonth() + 1);
      case "DD":
        return pad(date.getDate());
      case "D":
        return String(date.getDate());
      case "dddd":
        return WEEKDAYS[date.getDay()] ?? "";
      case "ddd":
        return (WEEKDAYS[date.getDay()] ?? "").slice(0, 3);
      case "HH":
        return pad(hours);
      case "H":
        return String(hours);
      case "hh":
        return pad(hours % 12 || 12);
      case "h":
        return String(hours % 12 || 12);
      case "mm":
        return pad(date.getMinutes());
      case "m":
        return String(date.getMinutes());
      case "ss":
        return pad(date.getSeconds());
      case "s":
        return String(date.getSeconds());
      default:
        return hours < 12 ? "AM" : "PM";
    }
  });
}

/** Month and year shifts clamp to the last day of a shorter month. */
export function shiftDate(
  date: Date,
  amount: number,
  unit: "d" | "w" | "m" | "y",
): Date {
  const shifted = new Date(date.getTime());
  if (unit === "d" || unit === "w") {
    shifted.setDate(shifted.getDate() + amount * (unit === "w" ? 7 : 1));
    return shifted;
  }
  const day = shifted.getDate();
  shifted.setDate(1);
  if (unit === "m") {
    shifted.setMonth(shifted.getMonth() + amount);
  } else {
    shifted.setFullYear(shifted.getFullYear() + amount);
  }
  const lastDay = new Date(
    shifted.getFullYear(),
    shifted.getMonth() + 1,
    0,
  ).getDate();
  shifted.setDate(Math.min(day, lastDay));
  return shifted;
}

export function noteTitle(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  return name.replace(/\.(md|markdown)$/i, "");
}

export function noteFolder(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}

/**
 * Replaces known `{{variables}}`. Unknown names stay as written, and a
 * backslash before the braces keeps a known one literal.
 */
export function expandVariables(
  text: string,
  context: VariableContext,
): string {
  return text.replace(
    VARIABLE,
    (
      match: string,
      escape: string,
      name: string,
      sign: string | undefined,
      amount: string | undefined,
      unit: string | undefined,
      format: string | undefined,
    ) => {
      const base = baseDate(name, context.now);
      const dateLike = base !== null;
      if (!dateLike && (sign !== undefined || format !== undefined)) {
        return match;
      }
      const value = dateLike
        ? dateValue(name, base, sign, amount, unit, format, context)
        : textValue(name, context);
      if (value === null) {
        return match;
      }
      return escape ? match.slice(1) : value;
    },
  );
}

function baseDate(name: string, now: Date): Date | null {
  switch (name) {
    case "date":
    case "time":
    case "datetime":
    case "weekday":
      return now;
    case "tomorrow":
      return shiftDate(now, 1, "d");
    case "yesterday":
      return shiftDate(now, -1, "d");
    default:
      return null;
  }
}

function dateValue(
  name: string,
  base: Date,
  sign: string | undefined,
  amount: string | undefined,
  unit: string | undefined,
  format: string | undefined,
  context: VariableContext,
): string {
  const date =
    sign && amount && unit
      ? shiftDate(
          base,
          Number(amount) * (sign === "-" ? -1 : 1),
          unit as "d" | "w" | "m" | "y",
        )
      : base;
  const custom = format?.trim();
  if (custom) {
    return formatDate(date, custom);
  }
  switch (name) {
    case "time":
      return formatDate(date, context.timeFormat);
    case "datetime":
      return `${formatDate(date, context.dateFormat)} ${formatDate(date, context.timeFormat)}`;
    case "weekday":
      return formatDate(date, "dddd");
    default:
      return formatDate(date, context.dateFormat);
  }
}

function textValue(name: string, context: VariableContext): string | null {
  switch (name) {
    case "title":
      return noteTitle(context.notePath);
    case "path":
      return context.notePath;
    case "folder":
      return noteFolder(context.notePath);
    default:
      return null;
  }
}
