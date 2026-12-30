import { cloneElement, createContext, useContext, type ReactElement, type ReactNode } from "react";
import { library as base } from "@openuidev/intelligent-ui-library";
import type { ElementNode } from "@openuidev/lang-core";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@openuidev/react-components";
import { pathOf, read, segments, write, type Path, type Scope, type Segment } from "./bindings";
import { Cell } from "./cell";
import { insertLine, insertRow, isPicked, removeLine, removeRow } from "./rows";
import { Rows, type RowActions } from "./row-actions";
import { argument, listItems, replace, slice, strings, type Span } from "./source";

export type Change = { dsl?: string; data?: unknown };
export type Editing = {
  dsl: string;
  data: unknown;
  /** The program's components, by statement name, with their expressions as parsed. */
  nodes: Map<string, ElementNode>;
  onChange(change: Change): void;
};
export const EditingContext = createContext<Editing | null>(null);

type Props = { props: Record<string, any>; renderNode(value: unknown): ReactNode; statementId?: string };
const components = base.components as unknown as Record<string, { component(props: Props): ReactElement<{ children?: ReactNode }> }>;

/** The library's own look for **bold**, `code` and links in a text. undefined when the text has none. */
function marks(text: string): ReactNode {
  return /[*`~]|\]\(/.test(text) ? components.Text!.component({ props: { text }, renderNode: () => null }).props.children : undefined;
}
const formatted = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** A text's pieces, each edited where it is kept. `literals` are the program's own strings, in the same order. */
function Pieces({ parts, literals, editing, table, numeric }: { parts: Segment[]; literals: Span[] | null; editing: Editing; table?: boolean; numeric?: boolean }) {
  const written = parts.filter((part) => "literal" in part).length;
  const spans = literals?.length === written ? literals : null;
  let nth = 0;
  return parts.map((part, i) => {
    if ("path" in part) {
      const value = read(editing.data, part.path);
      const view = typeof value === "string" ? marks(value) : table && typeof value === "number" && formatted(value) !== String(value) ? formatted(value) : undefined;
      return <Cell key={i} value={value} view={view} numeric={numeric} onSave={(next) => editing.onChange({ data: write(editing.data, part.path, next) })} />;
    }
    const span = spans?.[nth++];
    const view = marks(part.literal);
    if (!span) return <span key={i}>{view ?? part.literal}</span>;
    return <Cell key={i} value={part.literal} view={view} onSave={(next) => editing.onChange({ dsl: replace(editing.dsl, span, JSON.stringify(next)) })} />;
  });
}

/** A component whose first argument is its text. */
function editableText(name: string) {
  const { component } = components[name]!;
  return {
    ...components[name]!,
    component: function EditableText(p: Props) {
      const editing = useContext(EditingContext);
      const node = p.statementId ? editing?.nodes.get(p.statementId) : undefined;
      const parts = node && segments(node.props.text, editing!.data);
      const drawn = component(p);
      if (!parts) return drawn;
      const span = argument(editing!.dsl, p.statementId!, 0);
      return cloneElement(drawn, {}, <Pieces parts={parts} literals={span && strings(editing!.dsl, span)} editing={editing!} />);
    },
  };
}

// The library's own rule for which columns are numbers and sit on the right (its DataTable).
const NUMERIC = /^[-+−]?[$€£¥₹]?\s?\d[\d,]*(\.\d+)?\s?(%|[kmb]|bn|ms|s|sec|min|hr?|hrs|days?|kg|g|mg|lbs?|km|m|cm|mm|ft|mi|ml|l|°[cf]|[kmgt]?b|km\/h|mph)?$/i;
const isBlank = (value: unknown) => value == null || value === "" || (typeof value === "string" && /^(n\/a|—|–|-)$/i.test(value.trim()));
const isNumeric = (cells: unknown[]) => cells.length > 0 && cells.every((v) => typeof v === "number" || (typeof v === "string" && NUMERIC.test(v.trim())));

/** The parts of `@Each($data.list, "row", [...])`. null for rows made any other way. */
function eachSource(rows: any): { list: Path; item: string; template: unknown[] } | null {
  if (rows?.k !== "Comp" || rows.name !== "Each") return null;
  const [from, item, template] = rows.args;
  const list = pathOf(from);
  return list && item?.k === "Str" && template?.k === "Arr" ? { list, item: item.v, template: template.els } : null;
}

/** What a cell was written as: its expression, and what `row` in it stands for. */
function cellSource(rows: any, r: number, c: number): { node: unknown; scope?: Scope; repeated: boolean } | null {
  if (rows?.k === "Comp" && rows.name === "Each") {
    const each = eachSource(rows);
    return each && { node: each.template[c], scope: { [each.item]: [...each.list, r] }, repeated: true };
  }
  const row = (rows?.k === "Arr" ? rows.els : rows)?.[r];
  return { node: (row?.k === "Arr" ? row.els : row)?.[c], repeated: false };
}

const EditableTable = {
  ...components.Table!,
  component: function EditableTable(p: Props) {
    const editing = useContext(EditingContext);
    const node = p.statementId ? editing?.nodes.get(p.statementId) : undefined;
    const { columns, rows } = p.props as { columns: unknown[]; rows: unknown[][] };
    if (!node || !Array.isArray(columns) || !Array.isArray(rows) || !rows.every(Array.isArray)) return components.Table!.component(p);

    const { dsl } = editing!;
    const heads = listItems(dsl, argument(dsl, p.statementId!, 0));
    const written = argument(dsl, p.statementId!, 1);
    const lines = listItems(dsl, written);
    const align = columns.map((_, c) => (isNumeric(rows.map((row) => row[c]).filter((v) => !isBlank(v))) ? ("right" as const) : undefined));

    const head = (title: unknown, c: number) => {
      const span = heads?.length === columns.length && /^["']/.test(slice(dsl, heads[c]!)) ? heads[c]! : null;
      return span ? <Cell value={String(title)} onSave={(next) => editing!.onChange({ dsl: replace(dsl, span, JSON.stringify(next)) })} /> : String(title ?? "");
    };
    const cell = (value: unknown, r: number, c: number) => {
      const source = cellSource(node.props.rows, r, c);
      const span = source && !source.repeated && lines?.length === rows.length ? listItems(dsl, lines[r]!)?.[c] : null;
      if (span && (typeof source!.node === "number" || source!.node === null)) {
        const view = typeof value === "number" && formatted(value) !== String(value) ? formatted(value) : undefined;
        return <Cell value={value} view={view} numeric={align[c] === "right"} onSave={(next) => editing!.onChange({ dsl: replace(dsl, span, JSON.stringify(next)) })} />;
      }
      const parts = source && segments(source.node, editing!.data, source.scope);
      if (parts) return <Pieces table numeric={align[c] === "right"} parts={parts} literals={span ? strings(dsl, span) : null} editing={editing!} />;
      if (typeof value === "number") return formatted(value);
      return typeof value === "string" ? (marks(value) ?? value) : p.renderNode(value);
    };

    const each = eachSource(node.props.rows);
    const kept = each && read(editing!.data, each.list);
    let actions: RowActions | null = null;
    if (each && Array.isArray(kept) && kept.length === rows.length && kept.every((row) => typeof row === "object" && row !== null && !Array.isArray(row))) {
      const fields = each.template.flatMap((el) => { const path = pathOf(el, { [each.item]: [] }); return typeof path?.[0] === "string" ? [path[0]] : []; });
      actions = {
        insert: (at) => editing!.onChange(insertRow({ dsl, data: editing!.data }, each.list, at, fields)),
        remove: (at) => editing!.onChange(removeRow({ dsl, data: editing!.data }, each.list, at)),
        canRemove: (at) => !isPicked(dsl, each.list, at),
      };
    } else if (written && lines?.length === rows.length) {
      actions = {
        insert: (at) => editing!.onChange({ dsl: insertLine(dsl, written, at, rows[at - 1] ?? rows[at] ?? columns) }),
        remove: (at) => editing!.onChange({ dsl: removeLine(dsl, written, at) }),
        canRemove: () => true,
      };
    }

    const table = (
      <Table className="oe-table" containerStyle={{ boxSizing: "border-box" }}>
        <TableHeader><TableRow>{columns.map((title, c) => <TableHead key={c} align={align[c]}>{head(title, c)}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {rows.map((row, r) => <TableRow key={r}>{columns.map((_, c) => <TableCell key={c} align={align[c]}>{cell(row[c], r, c)}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    );
    // Also without actions: the data is a moment ahead of the rows after a change, and Rows must outlast that.
    return <Rows count={rows.length} actions={actions}>{table}</Rows>;
  },
};

/** The Intelligent UI library, with texts and tables that can be edited in place. */
export const editableLibrary = base.extend({
  components: { override: [...["Text", "Title", "Caption", "Label"].map(editableText), EditableTable] as never },
});
