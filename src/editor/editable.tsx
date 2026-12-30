import { cloneElement, createContext, isValidElement, useContext, type ReactElement, type ReactNode } from "react";
import { library as base } from "@openuidev/intelligent-ui-library";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@openuidev/react-components";
import { z } from "zod";
import { itemPath, pathOf, read, segments, write, type Path, type Scope } from "./bindings";
import { Block, Cell } from "./cell";
import { eachCall, expression, type Call } from "./compile";
import { Rows, type RowActions } from "./row-actions";
import { insertLine, insertRow, isPicked, removeLine, removeRow } from "./rows";
import { listItems, replace, resolve, strings, type Span } from "./source";

export type Change = { dsl?: string; data?: unknown };
export type Editing = {
  dsl: string;
  data: unknown;
  /** Every component call in the program, by where it is written. */
  calls: Map<number, Call>;
  onChange(change: Change): void;
};
export const EditingContext = createContext<Editing | null>(null);

/** The prop `compile` adds: where the call is written, the @Each items around it, and the list it draws. */
const MARK = "oeSource";
type Mark = [at: number, items?: Record<string, unknown>, list?: unknown[]];

type Props = { props: Record<string, any>; renderNode(value: unknown): ReactNode; statementId?: string };
type View = (p: Props) => ReactElement<any>;
type Definition = { name: string; description: string; props: z.ZodObject; component: View };
const components = base.components as unknown as Record<string, Definition>;
const view = (name: string): View => components[name]!.component;

/** The library's own look for **bold**, `code` and links in a text. undefined when the text has none. */
function marks(text: string): ReactNode {
  return /[*`~]|\]\(/.test(text) ? view("Text")({ props: { text }, renderNode: () => null }).props.children : undefined;
}
const formatted = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

type Look = { /** Numbers as a table shows them. */ table?: boolean; numeric?: boolean };
type Row = { span: Span; scope: Scope } | { path: Path };

/** What one component on the page was written as, and how to edit it there. null when that cannot be told. */
function source(editing: Editing | null, props: Record<string, any>) {
  const mark = props[MARK] as Mark | undefined;
  const call = mark && editing?.calls.get(mark[0]);
  if (!editing || !call) return null;
  const { dsl, data } = editing;
  const names = Object.keys(components[call.name]!.props.shape);

  const scope: Scope = {};
  for (const { item, list } of call.scope) {
    const path = itemPath(mark[1]?.[item], pathOf(expression(dsl, list, Object.keys(scope)), scope), data);
    if (path) scope[item] = path;
    else delete scope[item];
  }
  const items = call.scope.map(({ item }) => item);

  const setText = (span: Span, value: unknown) => editing.onChange({ dsl: replace(dsl, span, JSON.stringify(value)) });
  const setData = (path: Path, value: unknown) => editing.onChange({ data: write(data, path, value) });

  const field = (path: Path, { table, numeric }: Look, key?: number) => {
    const value = read(data, path);
    const look = typeof value === "string" ? marks(value) : table && typeof value === "number" && formatted(value) !== String(value) ? formatted(value) : undefined;
    return <Cell key={key} value={value} view={look} numeric={numeric} onSave={(next) => setData(path, next)} />;
  };

  /** An expression's pieces, each edited where it is kept. null when any of it is computed. */
  const edit = (at: Span | null | undefined, look: Look = {}, within: Scope = scope): ReactNode => {
    if (!at) return null;
    const span = resolve(dsl, at);
    const node = expression(dsl, span, [...items, ...Object.keys(within)]);
    if (node.k === "Num" || node.k === "Null") {
      const value = node.k === "Num" ? node.v : null;
      return <Cell value={value} view={look.table && value !== null && formatted(value) !== String(value) ? formatted(value) : undefined} numeric={look.numeric} onSave={(next) => setText(span, next)} />;
    }
    const parts = segments(node, data, within);
    if (!parts) return null;
    const literals = strings(dsl, span);
    // Fewer or more strings than pieces: some come from another statement, and stay as they are.
    const own = literals.length === parts.filter((part) => "literal" in part).length;
    let nth = 0;
    return parts.map((part, i) => {
      if ("path" in part) return field(part.path, look, i);
      const written = literals[nth++]!;
      return own ? <Cell key={i} value={part.literal} view={marks(part.literal)} onSave={(next) => setText(written, next)} /> : <span key={i}>{marks(part.literal) ?? part.literal}</span>;
    });
  };

  const arg = (name: string): Span | null => {
    const at = call.args[names.indexOf(name)];
    return at ? resolve(dsl, at) : null;
  };

  /** What each item of a list argument was written as, or is kept as. */
  const rows = (name: string) => {
    const span = arg(name);
    if (!span) return null;
    const each = eachCall(dsl, span);
    if (each) {
      const list = pathOf(expression(dsl, each.list, items), scope);
      const drawn = mark[2] ?? [];
      const path = (i: number) => (list ? [...list, i] : itemPath(drawn[i], null, data));
      return { span, each, list, path, count: drawn.length, at: (i: number): Row | null => { const row = path(i); return { span: each.template, scope: row ? { ...scope, [each.item]: row } : scope }; } };
    }
    const lines = listItems(dsl, span);
    if (lines) return { span, each: null, list: null, path: () => null, count: lines.length, at: (i: number): Row | null => (lines[i] ? { span: resolve(dsl, lines[i]), scope } : null) };
    const list = pathOf(expression(dsl, span, items), scope);
    return list && { span, each: null, list, path: (i: number): Path => [...list, i], count: (read(data, list) as unknown[])?.length, at: (i: number): Row | null => ({ path: [...list, i] }) };
  };

  return { dsl, data, arg, edit: (name: string, look?: Look) => edit(arg(name), look), span: edit, field, rows, setText, literal: (name: string) => {
    // A text edited whole: one string in the program, or one value in the data.
    const span = arg(name);
    const parts = span && segments(expression(dsl, span, items), data, scope);
    if (parts?.length !== 1) return null;
    const [part] = parts;
    if ("path" in part!) return { value: String(read(data, part.path) ?? ""), save: (next: unknown) => setData(part.path, next) };
    const [written] = strings(dsl, span!);
    return written ? { value: part!.literal, save: (next: unknown) => setText(written, next) } : null;
  } };
}

const useSource = (p: Props) => source(useContext(EditingContext), p.props);
const isElement = (value: any) => value?.type === "element";

/** Text, or a list mixing texts and components: those edit themselves. */
function TextView(p: Props) {
  const own = useSource(p);
  const drawn = view("Text")(p);
  if (!own) return drawn;
  if (!Array.isArray(p.props.text)) return cloneElement(drawn, {}, own.edit("text") ?? drawn.props.children);
  const parts = listItems(own.dsl, own.arg("text")!);
  const shown = drawn.props.children as ReactNode[];
  if (parts?.length !== p.props.text.length || shown.length !== parts!.length) return drawn;
  return cloneElement(drawn, {}, parts!.map((part, i) => (isElement(p.props.text[i]) ? shown[i] : <span key={i}>{own.span(part) ?? shown[i]}</span>)));
}

/** A component whose text is its children, or another prop of the view it draws. */
const textView = (name: string, props: Record<string, string> = { text: "children" }): View =>
  function EditableText(p) {
    const own = useSource(p);
    const drawn = view(name)(p);
    if (!own) return drawn;
    const edited: Record<string, ReactNode> = {};
    for (const [prop, target] of Object.entries(props)) {
      const pieces = p.props[prop] == null ? null : own.edit(prop);
      if (pieces) edited[target] = pieces;
    }
    return cloneElement(drawn, edited);
  };

function MarkdownView(p: Props) {
  const text = useSource(p)?.literal("text");
  const drawn = view("Markdown")(p);
  return text ? <Block value={text.value} view={drawn} onSave={text.save} /> : drawn;
}

/** The library's list draws its items itself, so their texts are put in here. */
function ListView(p: Props) {
  const editing = useContext(EditingContext);
  const own = source(editing, p.props);
  const drawn = view("List")(p);
  const rows = own?.rows("items");
  const values: any[] = Array.isArray(p.props.items) ? p.props.items : [];
  const items = drawn.props.items as ReactNode[];
  if (!own || items.length !== values.length) return drawn;
  return cloneElement(drawn, {
    items: items.map((item, i) => {
      const value = values[i];
      if (isElement(value)) {
        const entry = value.typeName === "ListItem" && isValidElement(item) ? source(editing, value.props) : null;
        if (!entry) return item;
        const title = entry.edit("title");
        const description = value.props.description == null ? null : entry.edit("description");
        return cloneElement(item as ReactElement<any>, { ...(title && { title }), ...(description && { description }) });
      }
      const row = rows?.count === values.length ? rows.at(i) : null;
      if (!row || value == null) return item;
      return "path" in row ? own.field(row.path, {}) : (own.span(row.span, {}, row.scope) ?? item);
    }),
  });
}

// The library's own rule for which columns are numbers and sit on the right (its DataTable).
const NUMERIC = /^[-+−]?[$€£¥₹]?\s?\d[\d,]*(\.\d+)?\s?(%|[kmb]|bn|ms|s|sec|min|hr?|hrs|days?|kg|g|mg|lbs?|km|m|cm|mm|ft|mi|ml|l|°[cf]|[kmgt]?b|km\/h|mph)?$/i;
const isBlank = (value: unknown) => value == null || value === "" || (typeof value === "string" && /^(n\/a|—|–|-)$/i.test(value.trim()));
const isNumeric = (cells: unknown[]) => cells.length > 0 && cells.every((v) => typeof v === "number" || (typeof v === "string" && NUMERIC.test(v.trim())));
const isRecord = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value);

function TableView(p: Props) {
  const editing = useContext(EditingContext);
  const own = source(editing, p.props);
  const { columns, rows } = p.props as { columns: unknown[]; rows: unknown[][] };
  if (!own || !Array.isArray(columns) || !Array.isArray(rows) || !rows.every(Array.isArray)) return view("Table")(p);

  const { dsl, data } = own;
  const heads = listItems(dsl, own.arg("columns"));
  const written = own.rows("rows");
  const align = columns.map((_, c) => (isNumeric(rows.map((row) => row[c]).filter((v) => !isBlank(v))) ? ("right" as const) : undefined));

  const cell = (value: unknown, r: number, c: number) => {
    if (isElement(value)) return p.renderNode(value);
    const row = written?.count === rows.length ? written.at(r) : null;
    const look = { table: true, numeric: align[c] === "right" };
    const span = row && "span" in row ? listItems(dsl, row.span)?.[c] : null;
    const pieces = row && ("path" in row ? (value == null || typeof value !== "object" ? own.field([...row.path, c], look) : null) : own.span(span, look, row.scope));
    if (pieces) return pieces;
    if (typeof value === "number") return formatted(value);
    return typeof value === "string" ? (marks(value) ?? value) : p.renderNode(value);
  };

  let actions: RowActions | null = null;
  const change = editing!.onChange;
  if (written?.each) {
    const { each, list } = written;
    const kept = list && read(data, list);
    // Sorted or filtered rows can go, but a new one would not stay where it was added.
    const insert = list && Array.isArray(kept) && kept.length === rows.length && kept.every(isRecord)
      ? (at: number) => {
          const fields = (listItems(dsl, each.template) ?? []).flatMap((span) => { const path = pathOf(expression(dsl, span, [each.item]), { [each.item]: [] }); return typeof path?.[0] === "string" ? [path[0]] : []; });
          change(insertRow({ dsl, data }, list, at, fields));
        }
      : undefined;
    const place = (at: number) => { const path = written.path(at); const index = path?.at(-1); return typeof index === "number" ? { list: path!.slice(0, -1), index } : null; };
    if (insert || rows.every((_, at) => place(at))) {
      actions = {
        insert,
        remove: (at) => { const row = place(at)!; change(removeRow({ dsl, data }, row.list, row.index)); },
        canRemove: (at) => { const row = place(at); return !!row && !isPicked(dsl, row.list, row.index); },
      };
    }
  } else if (written && !written.list && written.count === rows.length) {
    actions = {
      insert: (at) => change({ dsl: insertLine(dsl, written.span, at, rows[at - 1] ?? rows[at] ?? columns) }),
      remove: (at) => change({ dsl: removeLine(dsl, written.span, at) }),
      canRemove: () => true,
    };
  }

  return (
    // Also without actions: the data is a moment ahead of the rows after a change, and Rows must outlast that.
    <Rows count={rows.length} actions={actions}>
      <Table className="oe-table" containerStyle={{ boxSizing: "border-box" }}>
        <TableHeader><TableRow>{columns.map((title, c) => <TableHead key={c} align={align[c]}>{(heads?.length === columns.length && own.span(heads[c])) || String(title ?? "")}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.map((row, r) => <TableRow key={r}>{columns.map((_, c) => <TableCell key={c} align={align[c]}>{cell(row[c], r, c)}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Rows>
  );
}

const EDITABLE: Record<string, View> = {
  Text: TextView,
  Title: textView("Title"),
  Caption: textView("Caption"),
  Label: textView("Label"),
  Badge: textView("Badge", { text: "text" }),
  Link: textView("Link"),
  Quote: textView("Quote", { text: "children", cite: "cite" }),
  Markdown: MarkdownView,
  List: ListView,
  Table: TableView,
};

export const isComponent = (name: string) => Object.hasOwn(components, name);

/** The Intelligent UI library, for a compiled program: every component takes the mark first, and these can be edited in place. */
export const editableLibrary = base.extend({
  components: {
    override: Object.values(components).map((definition) => ({
      ...definition,
      props: z.object({ [MARK]: z.any(), ...definition.props.shape }),
      component: EDITABLE[definition.name] ?? definition.component,
    })) as never,
  },
});
