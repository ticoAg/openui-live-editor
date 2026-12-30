import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { library } from "@openuidev/intelligent-ui-library";
import { createParser, isElementNode, type ElementNode } from "@openuidev/lang-core";
import { ChartLine, Eye, EyeOff, GripVertical, List, Quote, Square, Table, Tag, Type } from "lucide-react";
import { pathOf, read, segments, type Scope } from "./bindings";
import { arrange, canHide, outline, toggle, type Module } from "./source";

const ICONS: Record<string, typeof Type> = { Text: Type, Title: Type, Caption: Type, Label: Type, Markdown: Type, Quote, Badge: Tag, List, Table, Chart: ChartLine };
const parser = createParser(library.toJSONSchema(), library.root);

/** A module as parsed: the program with only that one on the page. */
function parseModule(dsl: string, { source }: Module): ElementNode | undefined {
  const children = parser.parse(`${dsl}\nroot = Col([${source}])`).root?.props.children;
  return Array.isArray(children) ? children.find(isElementNode) : undefined;
}

/** What a module says, short enough for a list: its text, its columns, or the first text inside it. An @Each speaks for its first item. */
function summary(value: any, data: unknown, scope: Scope = {}): string {
  const parts = segments(value, data, scope);
  if (parts) return parts.map((part) => ("path" in part ? String(read(data, part.path) ?? "") : part.literal)).join("");
  if (Array.isArray(value)) return first(value, data, scope);
  if (value?.k === "Arr") return first(value.els, data, scope);
  if (value?.k === "Comp" && value.name === "Each") {
    const [from, item, template] = value.args;
    const list = pathOf(from, scope);
    return summary(template, data, list && item?.k === "Str" ? { ...scope, [item.v]: [...list, 0] } : scope);
  }
  if (value?.k === "Comp") return value.fn ? "" : first(value.args, data, scope);
  if (!isElementNode(value)) return "";
  const { text, title, label, columns, series, items, children } = value.props;
  // A table's first column names its rows, often the same way in every table.
  const names = Array.isArray(columns) ? columns.slice(columns.length > 1 ? 1 : 0) : series;
  if (Array.isArray(names)) return names.filter((name) => typeof name === "string").join(" · ");
  return first([text, title, label, items, children], data, scope);
}
function first(values: unknown[], data: unknown, scope: Scope): string {
  for (const value of values) { const found = summary(value, data, scope); if (found) return found; }
  return "";
}
/** Without Markdown's marks. */
const plain = (text: string) => text.replace(/^[#>\s-]+/, "").replace(/\*\*|`/g, "").split("\n")[0]!;

/** The program's modules: drag to reorder, the eye hides one or brings it back. */
export function Outline({ dsl, data, onDslChange, onSelect }: { dsl: string; data: unknown; onDslChange(dsl: string): void; onSelect?(index: number): void }) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ key: string; order: Module[] } | null>(null);
  const modules = useMemo(() => outline(dsl), [dsl]);
  const nodes = useMemo(() => new Map(modules?.map((m) => [m.key, parseModule(dsl, m)])), [dsl, modules]);
  if (!modules) return null;

  const order = drag?.order ?? modules;
  const moved = (from: Module[], key: string, to: number) => {
    const next = from.filter((m) => m.key !== key);
    next.splice(to, 0, from.find((m) => m.key === key)!);
    return next;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return;
    const others = [...list.current!.children].filter((row) => (row as HTMLElement).dataset.name !== drag.key);
    const to = others.filter((row) => { const box = row.getBoundingClientRect(); return e.clientY > box.top + box.height / 2; }).length;
    setDrag({ key: drag.key, order: moved(drag.order, drag.key, to) });
  };
  const onPointerUp = () => {
    if (drag && drag.order.some((m, i) => m !== modules[i])) onDslChange(arrange(dsl, drag.order));
    setDrag(null);
  };
  const onKeyDown = (e: KeyboardEvent, key: string) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    // Past the hidden ones, which have no place of their own on the page.
    let to = modules.findIndex((m) => m.key === key) + step;
    while (modules[to]?.hidden) to += step;
    if (to >= 0 && to < modules.length) onDslChange(arrange(dsl, moved(modules, key, to)));
  };

  return (
    <ul className="outline" ref={list}>
      {order.map((module) => {
        const { key, source, hidden: off } = module;
        const node = nodes.get(key);
        const text = plain(summary(node, data)) || (node?.typeName === "Divider" ? "" : source);
        const name = text || source;
        const Icon = ICONS[node?.typeName ?? ""] ?? Square;
        return (
          <li key={key} data-name={key} data-hidden={off || undefined} data-dragging={drag?.key === key || undefined}>
            <button className="grip" aria-label={`移动 ${name}`} disabled={off} onKeyDown={(e) => onKeyDown(e, key)}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ key, order: modules }); }}
              onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setDrag(null)}>
              <GripVertical size={14} />
            </button>
            <button className="module" disabled={off} aria-label={name} onClick={() => onSelect?.(modules.filter((m) => !m.hidden).indexOf(module))}>
              {node?.typeName === "Divider" ? <hr /> : <><Icon size={14} /><span>{text}</span></>}
            </button>
            <button className="eye" aria-label={`${off ? "显示" : "隐藏"} ${name}`} disabled={!canHide(module)} onClick={() => onDslChange(toggle(dsl, modules, key))}>{off ? <EyeOff size={14} /> : <Eye size={14} />}</button>
          </li>
        );
      })}
    </ul>
  );
}
