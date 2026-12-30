import { read, write, type Path } from "./bindings";
import { insideText, listItems, replace, slice, statements, type Span } from "./source";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where the program picks one row of a list by its number, as in `$data.exams[2].date`. */
function picks(dsl: string, list: Path): { span: Span; index: number }[] {
  const path = list.map((key) => (typeof key === "number" ? `\\s*\\[\\s*${key}\\s*\\]` : `\\s*\\.\\s*${escape(key)}`)).join("");
  let names = `\\$data${path}`;
  // `exams = $data.exams` makes exams[2] the same row.
  for (const [name, span] of statements(dsl)) if (new RegExp(`^(?:${names})$`).test(slice(dsl, span))) names += `|\\b${escape(name)}`;
  const text = insideText(dsl);
  return [...dsl.matchAll(new RegExp(`(?<![\\w.])(?:${names})\\s*\\[\\s*(\\d+)\\s*\\]`, "g"))]
    .filter((match) => !text(match.index))
    .map((match) => {
      const end = match.index + match[0].lastIndexOf(match[1]!);
      return { span: [end, end + match[1]!.length], index: Number(match[1]) };
    });
}

/** Whether the program names this row by its number, so that it cannot go. */
export const isPicked = (dsl: string, list: Path, row: number) => picks(dsl, list).some((pick) => pick.index === row);

/** The program with every pick from `from` on moved, so that it still names the same row. */
const shift = (dsl: string, list: Path, from: number, by: number) =>
  picks(dsl, list).reduceRight((code, { span, index }) => (index >= from ? replace(code, span, String(index + by)) : code), dsl);

/** An empty value of the same kind, so that what is typed there later becomes that kind. */
const empty = (value: unknown) => (typeof value === "string" ? "" : Array.isArray(value) ? [] : null);

type Doc = { dsl: string; data: unknown };

/** An empty row with the fields its neighbour has, or those the table shows when there is none. */
export function insertRow({ dsl, data }: Doc, list: Path, at: number, fields: string[]): Doc {
  const rows = read(data, list) as unknown[];
  const like = (rows[at - 1] ?? rows[at] ?? Object.fromEntries(fields.map((field) => [field, null]))) as object;
  const row = Object.fromEntries(Object.entries(like).map(([field, value]) => [field, empty(value)]));
  return { dsl: shift(dsl, list, at, 1), data: write(data, list, rows.toSpliced(at, 0, row)) };
}

export function removeRow({ dsl, data }: Doc, list: Path, at: number): Doc {
  return { dsl: shift(dsl, list, at + 1, -1), data: write(data, list, (read(data, list) as unknown[]).toSpliced(at, 1)) };
}

/** The same for a table written in the program: `list` is its [[...], [...]]. */
export function insertLine(dsl: string, list: Span, at: number, like: unknown[]): string {
  const lines = listItems(dsl, list)!;
  const line = JSON.stringify(like.map((value) => (typeof value === "number" ? null : "")));
  if (at > 0) return replace(dsl, [lines[at - 1]![1], lines[at - 1]![1]], `, ${line}`);
  return replace(dsl, [list[0] + 1, list[0] + 1], lines.length ? `${line}, ` : line);
}

export function removeLine(dsl: string, list: Span, at: number): string {
  const lines = listItems(dsl, list)!;
  const next = lines[at + 1];
  return replace(dsl, next ? [lines[at]![0], next[0]] : [lines[at - 1]?.[1] ?? lines[at]![0], lines[at]![1]], "");
}
