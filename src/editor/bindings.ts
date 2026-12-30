import type { ASTNode } from "@openuidev/lang-core";

/** Where a value sits in $data. */
export type Path = (string | number)[];
export type Scope = Record<string, Path>;

/** The path an expression names, e.g. `$data.a[0].b`, or `row.b` with row's path in scope. null for anything computed. */
export function pathOf(node: unknown, scope: Scope = {}): Path | null {
  const n = node as ASTNode | null;
  if (n?.k === "StateRef") return n.n === "$data" ? [] : null;
  if (n?.k === "Ref") return scope[n.n] ?? null;
  if (n?.k !== "Member" && n?.k !== "Index") return null;
  const object = pathOf(n.obj, scope);
  if (!object) return null;
  if (n.k === "Member") return [...object, n.field];
  return n.index.k === "Num" || n.index.k === "Str" ? [...object, n.index.v] : null;
}

/** The field that carries an object's own path through the renderer: sorting, filtering and copying keep it. */
export const PATH = "oe__path";

export function withPaths(value: unknown, path: Path = []): unknown {
  if (Array.isArray(value)) return value.map((item, i) => withPaths(item, [...path, i]));
  if (typeof value !== "object" || value === null) return value;
  return { ...Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withPaths(item, [...path, key])])), [PATH]: JSON.stringify(path) };
}

/** Where an item of a list came from. A plain value has no path of its own: it is looked for, and must be there once. */
export function itemPath(item: unknown, list: Path | null, data: unknown): Path | null {
  const own = (item as Record<string, unknown> | null)?.[PATH];
  if (typeof own === "string") return JSON.parse(own);
  const all = list && read(data, list);
  if (!Array.isArray(all) || (typeof item !== "string" && typeof item !== "number")) return null;
  const at = all.indexOf(item);
  return at >= 0 && at === all.lastIndexOf(item) ? [...list!, at] : null;
}

/** A piece of a text: written in the program, or read from $data. */
export type Segment = { literal: string } | { path: Path };

/** The pieces of a string, a path, or several joined with +. null when any of it is computed. */
export function segments(node: unknown, data: unknown, scope?: Scope): Segment[] | null {
  if (typeof node === "string") return [{ literal: node }];
  const n = node as ASTNode | null;
  if (n?.k === "Str") return [{ literal: n.v }];
  if (n?.k === "BinOp" && n.op === "+") {
    const left = segments(n.left, data, scope);
    const right = segments(n.right, data, scope);
    // Two numbers are a sum, not a text.
    return left && right && (isText(left, data) || isText(right, data)) ? [...left, ...right] : null;
  }
  const path = pathOf(n, scope);
  return path && isEditable(data, path) ? [{ path }] : null;
}

const isText = (parts: Segment[], data: unknown) => parts.length > 1 || "literal" in parts[0]! || typeof read(data, parts[0].path) === "string";

export const read = (data: unknown, path: Path): unknown => path.reduce<any>((value, key) => value?.[key], data);

/** A text, a number or an empty value, inside an object or list that exists. */
function isEditable(data: unknown, path: Path): boolean {
  const parent = path.length ? read(data, path.slice(0, -1)) : null;
  const value = read(data, path);
  return typeof parent === "object" && parent !== null && (value == null || typeof value === "string" || typeof value === "number");
}

/** A copy of data with one value changed; what is around it stays the same object. */
export function write<T>(data: T, path: Path, value: unknown): T {
  if (!path.length) return value as T;
  const [key, ...rest] = path as [string | number, ...Path];
  const copy: any = Array.isArray(data) ? [...data] : { ...data };
  copy[key] = write(copy[key], rest, value);
  return copy;
}

/** What was typed, as the kind of value it replaces. undefined when it cannot be one. */
export function parseInput(before: unknown, typed: string): string | number | null | undefined {
  if (typeof before === "string") return typed;
  const text = typed.trim().replace(/(\d),(?=\d{3}\b)/g, "$1");
  if (!text) return null;
  const number = Number(text);
  if (Number.isFinite(number)) return number;
  return typeof before === "number" ? undefined : typed;
}
