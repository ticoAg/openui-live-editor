import { parseExpression, tokenize, type ASTNode } from "@openuidev/lang-core";
import { items, resolve, skip, slice, statements, type Span } from "./source";

/** A component call in the program. */
export type Call = {
  name: string;
  args: Span[];
  /** The @Each calls around it, outermost first: what each calls its item, and its list. */
  scope: { item: string; list: Span }[];
};

/** The components that take a list, and which argument that is. */
const LISTS: Record<string, number> = { Table: 1, List: 0 };

export type EachCall = { list: Span; item: string; template: Span };

/** The parts of an `@Each(list, "item", template)`, when that is what the span holds. */
export function eachCall(code: string, span: Span): EachCall | null {
  if (!/^@Each\s*\(/.test(slice(code, span))) return null;
  const args = items(code, code.indexOf("(", span[0]));
  const item = args?.[1] && /^(["'])([A-Za-z_]\w*)\1$/.exec(slice(code, args[1]))?.[2];
  return item && args[2] ? { list: args[0]!, item, template: args[2] } : null;
}

/**
 * The program as it is rendered: every component call gets a first argument that says where it
 * is written, `[offset, { row: row }, list]`. It comes back as a prop, so a component on the page
 * leads to its own source, also when it has no name or is one of many made by an @Each.
 */
export function compile(code: string, isComponent: (name: string) => boolean): { rendered: string; calls: Map<number, Call> } {
  const calls = new Map<number, Call>();
  const marks: { at: number; text: string }[] = [];

  const visit = ([start, end]: Span, scope: Call["scope"]) => {
    for (let i = start; i < end; ) {
      const next = skip(code, i);
      if (next > i) { i = next; continue; }
      if (code[i] !== "(") { i++; continue; }
      const name = /@?[A-Za-z_]\w*(?=\s*$)/.exec(code.slice(Math.max(start, i - 80), i))?.[0] ?? "";
      const args = items(code, i);
      if (!args) {
        // Still being typed: shown, but not edited in place yet.
        if (isComponent(name)) marks.push({ at: i + 1, text: `[${i}]${/^\s*$/.test(code.slice(i + 1, end)) ? "" : ", "}` });
        i++;
        continue;
      }
      if (isComponent(name)) {
        calls.set(i, { name, args, scope });
        const list = args[LISTS[name] ?? -1];
        const each = list && eachCall(code, resolve(code, list));
        const row = scope.map(({ item }) => `${item}: ${item}`).join(", ");
        marks.push({ at: i + 1, text: `[${i}, {${row}}${each ? `, ${slice(code, each.list)}` : ""}]${args.length ? ", " : ""}` });
      }
      const each = name === "@Each" ? eachCall(code, [code.lastIndexOf(name, i), end]) : null;
      args.forEach((arg, n) => visit(arg, each && n === 2 ? [...scope, { item: each.item, list: each.list }] : scope));
      i = Math.max(args.at(-1)?.[1] ?? i, i + 1);
    }
  };
  for (const span of statements(code).values()) visit(span, []);

  marks.sort((a, b) => a.at - b.at);
  let rendered = "";
  let from = 0;
  for (const { at, text } of marks) { rendered += code.slice(from, at) + text; from = at; }
  return { rendered: rendered + code.slice(from), calls };
}

/** An expression as parsed, with the names of statements replaced by what they stand for. */
export function expression(code: string, span: Span, items: string[] = []): ASTNode {
  const all = statements(code);
  const expand = (node: any, seen: string[]): any => {
    if (Array.isArray(node)) return node.map((item) => expand(item, seen));
    if (typeof node !== "object" || node === null) return node;
    if (node.k === "Ref" && !items.includes(node.n) && !seen.includes(node.n) && all.has(node.n)) {
      return expand(parseExpression(tokenize(slice(code, all.get(node.n)!))), [...seen, node.n]);
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, expand(value, seen)]));
  };
  return expand(parseExpression(tokenize(slice(code, span))), []);
}

