import { split, tokenize } from "@openuidev/lang-core";

/**
 * Edits OpenUI Lang as text: each one finds the piece that changes and replaces
 * only that, so the rest of the program keeps its layout and comments.
 */

/** Start and end offsets in the program. */
export type Span = [start: number, end: number];

const NAME = /^[A-Za-z_]\w*$/;
const CALL = /^[A-Z]\w*\s*\(/;

export const slice = (code: string, [start, end]: Span) => code.slice(start, end);
export const replace = (code: string, [start, end]: Span, text: string) => code.slice(0, start) + text + code.slice(end);

/** The offset after the string or comment that starts at i, or i when neither does. */
function skip(code: string, i: number): number {
  const c = code[i];
  if (c === '"' || c === "'") {
    let j = i + 1;
    while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
    return Math.min(j + 1, code.length);
  }
  if (c === "#" || (c === "/" && code[i + 1] === "/")) {
    const end = code.indexOf("\n", i);
    return end < 0 ? code.length : end;
  }
  return i;
}

/** The span without the space and comments around what it holds. */
function trim(code: string, [start, end]: Span): Span {
  let first = -1;
  let last = start;
  for (let i = start; i < end; ) {
    const next = Math.max(skip(code, i), i + 1);
    const isString = code[i] === '"' || code[i] === "'";
    if (isString || (next === i + 1 && !/[\s#]/.test(code[i]!))) {
      if (first < 0) first = i;
      last = next;
    }
    i = next;
  }
  return first < 0 ? [start, start] : [first, last];
}

/** The comma-separated items of the bracket at `open`. null when it never closes. */
function items(code: string, open: number): Span[] | null {
  const out: Span[] = [];
  let depth = 0;
  let start = open + 1;
  const push = (end: number) => {
    const span = trim(code, [start, end]);
    if (span[0] < span[1]) out.push(span);
    start = end + 1;
  };
  for (let i = open; i < code.length; ) {
    const next = skip(code, i);
    if (next > i) { i = next; continue; }
    const c = code[i]!;
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) { if (--depth === 0) { push(i); return out; } }
    else if (c === "," && depth === 1) push(i);
    i++;
  }
  return null;
}

// Every text and table on the page asks about the same program.
let latest = { code: "", all: new Map<string, Span>() };

/** Each statement's expression, by name. A name declared twice means the later one, as in the parser. */
export function statements(code: string): Map<string, Span> {
  if (code === latest.code) return latest.all;
  const out = new Map<string, Span>();
  for (const { id, start, end } of split(tokenize(code))) {
    if (start === undefined) continue;
    const equals = code.indexOf("=", start + id.length);
    if (equals >= 0) out.set(id, trim(code, [equals + 1, end ?? code.length]));
  }
  latest = { code, all: out };
  return out;
}

/** A component statement's argument. An argument that is only a name leads to that statement's expression. */
export function argument(code: string, id: string, index: number): Span | null {
  const all = statements(code);
  const call = all.get(id);
  if (!call || !CALL.test(slice(code, call))) return null;
  let span = items(code, code.indexOf("(", call[0]))?.[index] ?? null;
  for (const seen = new Set<string>(); span; ) {
    const name = slice(code, span);
    if (!NAME.test(name) || seen.has(name) || !all.has(name)) break;
    seen.add(name);
    span = all.get(name)!;
  }
  return span;
}

/** The items of a list written as [...]. */
export const listItems = (code: string, span: Span | null): Span[] | null => (span && code[span[0]] === "[" ? items(code, span[0]) : null);

/** Every string literal in a span, quotes included. */
export function strings(code: string, [start, end]: Span): Span[] {
  const out: Span[] = [];
  for (let i = start; i < end; ) {
    const next = skip(code, i);
    if (next > i && (code[i] === '"' || code[i] === "'")) out.push([i, next]);
    i = Math.max(next, i + 1);
  }
  return out;
}

/** Tells whether an offset is in a string or a comment. */
export function insideText(code: string): (offset: number) => boolean {
  const spans: Span[] = [];
  for (let i = 0; i < code.length; ) {
    const next = skip(code, i);
    if (next > i) spans.push([i, next]);
    i = Math.max(next, i + 1);
  }
  return (offset) => spans.some(([start, end]) => offset >= start && offset < end);
}

/** The names root lists, in order. null when root holds anything but names, e.g. a component written in place. */
export function modules(code: string): string[] | null {
  const names = listItems(code, argument(code, "root", 0))?.map((span) => slice(code, span));
  return names?.every((name) => NAME.test(name)) ? names : null;
}

export function setModules(code: string, names: string[]): string {
  const span = argument(code, "root", 0);
  const list = listItems(code, span);
  if (!span || !list) return code;
  // Up to the list's own closing bracket: a comment may follow it.
  const close = code.indexOf("]", list.at(-1)?.[1] ?? span[0]);
  return replace(code, [span[0], close + 1], `[${names.join(", ")}]`);
}

/** The names a span uses, without those that only appear in its text. */
function references(code: string, span: Span): Set<string> {
  let bare = "";
  for (let i = span[0]; i < span[1]; ) {
    const next = skip(code, i);
    if (next === i) bare += code[i];
    else bare += " ";
    i = Math.max(next, i + 1);
  }
  return new Set(bare.match(/[A-Za-z_$]\w*/g));
}

export type Module = { name: string; hidden: boolean };

/**
 * What root lists, plus the components nothing uses: those are the hidden ones. Hiding takes a
 * name off root's list and leaves its statement, so the program itself remembers it.
 */
export function outline(code: string): Module[] | null {
  const visible = modules(code);
  if (!visible) return null;
  const all = statements(code);
  const used = new Set<string>();
  for (const [name, span] of all) for (const ref of references(code, span)) if (ref !== name) used.add(ref);
  const order = [...all.keys()];
  const out: Module[] = visible.map((name) => ({ name, hidden: false }));
  for (const name of order) {
    if (name === "root" || used.has(name) || !CALL.test(slice(code, all.get(name)!)) || /^(Query|Mutation)\b/.test(slice(code, all.get(name)!))) continue;
    // After the closest earlier statement that is on the list: where it was, unless its neighbours moved.
    const before = order.slice(0, order.indexOf(name)).findLast((other) => out.some((m) => m.name === other));
    out.splice(before ? out.findIndex((m) => m.name === before) + 1 : 0, 0, { name, hidden: true });
  }
  return out;
}

/** A program copied with its Markdown fence, without the fence. */
export const withoutFence = (text: string) => /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(text)?.[1] ?? text;
