import { split, tokenize } from "@openuidev/lang-core";

/**
 * Edits OpenUI Lang as text: each one finds the piece that changes and replaces
 * only that, so the rest of the program keeps its layout and comments.
 */

/** Start and end offsets in the program. */
export type Span = [start: number, end: number];

export const NAME = /^[A-Za-z_]\w*$/;
export const CALL = /^[A-Z]\w*\s*\(/;

export const slice = (code: string, [start, end]: Span) => code.slice(start, end);
export const replace = (code: string, [start, end]: Span, text: string) => code.slice(0, start) + text + code.slice(end);

/** The offset after the string or comment that starts at i, or i when neither does. */
export function skip(code: string, i: number): number {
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
export function items(code: string, open: number): Span[] | null {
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

/** Where an expression is written: one that is only a name leads to that statement's expression. */
export function resolve(code: string, span: Span): Span {
  const all = statements(code);
  for (const seen = new Set<string>(); ; ) {
    const name = slice(code, span);
    if (!NAME.test(name) || seen.has(name) || !all.has(name)) return span;
    seen.add(name);
    span = all.get(name)!;
  }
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

/** One of root's children, as written there: a name, or a component in place. `key` tells two alike apart. */
export type Module = { key: string; source: string; hidden: boolean };

function rootList(code: string): Span | null {
  const root = statements(code).get("root");
  const first = root && CALL.test(slice(code, root)) ? items(code, code.indexOf("(", root[0]))?.[0] : null;
  const span = first ? resolve(code, first) : null;
  return listItems(code, span) && span;
}

/**
 * What root lists, plus the components nothing uses: those are the hidden ones. Hiding takes a
 * name off root's list and leaves its statement, so the program itself remembers it.
 */
export function outline(code: string): Module[] | null {
  const span = rootList(code);
  if (!span) return null;
  const all = statements(code);
  const used = new Set<string>();
  for (const [name, at] of all) for (const ref of references(code, at)) if (ref !== name) used.add(ref);
  const count = new Map<string, number>();
  const out = listItems(code, span)!.map((at): Module => {
    const source = slice(code, at);
    const nth = count.get(source) ?? 0;
    count.set(source, nth + 1);
    return { key: nth ? `${source}#${nth}` : source, source, hidden: false };
  });
  const order = [...all.keys()];
  for (const name of order) {
    const text = slice(code, all.get(name)!);
    if (name === "root" || used.has(name) || !CALL.test(text) || /^(Query|Mutation)\b/.test(text)) continue;
    // After the closest earlier statement that is on the list: where it was, unless its neighbours moved.
    const before = order.slice(0, order.indexOf(name)).findLast((other) => out.some((m) => m.source === other));
    out.splice(before ? out.findIndex((m) => m.source === before) + 1 : 0, 0, { key: name, source: name, hidden: true });
  }
  return out;
}

/** The program with these modules in this order. */
export function arrange(code: string, modules: Module[]): string {
  const span = rootList(code);
  if (!span) return code;
  const slots = listItems(code, span)!;
  const shown = modules.filter((m) => !m.hidden).map((m) => m.source);
  // Only the order changed: what is between them, line breaks and comments, stays.
  if (shown.length === slots.length) return slots.reduceRight((text, slot, i) => replace(text, slot, shown[i]!), code);
  // Up to the list's own closing bracket: a comment may follow it.
  const close = code.indexOf("]", slots.at(-1)?.[1] ?? span[0]);
  return replace(code, [span[0], close + 1], `[${shown.join(", ")}]`);
}

/** Whether a module can be hidden: it has a name, or can be given one. */
export const canHide = ({ source }: Module) => NAME.test(source) || CALL.test(source);

/** Hides a module or shows it again. Components written in place get a statement first, or hiding would lose them. */
export function toggle(code: string, modules: Module[], key: string): string {
  const flip = (m: Module) => (m.key === key ? { ...m, hidden: !m.hidden } : m);
  if (NAME.test(modules.find((m) => m.key === key)!.source)) return arrange(code, modules.map(flip));
  const taken = new Set(statements(code).keys());
  let added = "";
  const named = modules.map((m) => {
    if (!CALL.test(m.source)) return m;
    const kind = /^\w+/.exec(m.source)![0].toLowerCase();
    let n = 1;
    while (taken.has(kind + n)) n++;
    taken.add(kind + n);
    added += `\n${kind + n} = ${m.source}`;
    return { ...m, source: kind + n };
  });
  return arrange(code, named.map(flip)).trimEnd() + added;
}

/** A program copied with its Markdown fence, without the fence. */
export const withoutFence = (text: string) => /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(text)?.[1] ?? text;
