import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { isElementNode, type ElementNode } from "@openuidev/lang-core";
import { ChartLine, Eye, EyeOff, GripVertical, Square, Table, Type } from "lucide-react";
import { read, segments } from "./bindings";
import { parseNodes } from "./program";
import { outline, setModules } from "./source";

const ICONS: Record<string, typeof Type> = { Text: Type, Title: Type, Caption: Type, Label: Type, Table, Chart: ChartLine };

/** What a module says, short enough for a list: its text, its columns, or the first text inside it. */
function summary(node: ElementNode | undefined, data: unknown): string {
  if (!node) return "";
  const { text, columns, series, children } = node.props;
  const parts = segments(text, data);
  if (parts) return parts.map((part) => ("path" in part ? String(read(data, part.path) ?? "") : part.literal)).join("");
  // A table's first column names its rows, often the same way in every table.
  const names = Array.isArray(columns) ? columns.slice(columns.length > 1 ? 1 : 0) : series;
  if (Array.isArray(names)) return names.filter((name) => typeof name === "string").join(" · ");
  for (const child of Array.isArray(children) ? children : []) {
    const found = isElementNode(child) ? summary(child, data) : "";
    if (found) return found;
  }
  return "";
}

/** The program's modules: drag to reorder, the eye hides one or brings it back. */
export function Outline({ dsl, data, onDslChange, onSelect }: { dsl: string; data: unknown; onDslChange(dsl: string): void; onSelect?(index: number): void }) {
  const list = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<{ name: string; order: string[] } | null>(null);
  const modules = useMemo(() => outline(dsl), [dsl]);
  // With every module on the list, so that hidden ones have a text too.
  const nodes = useMemo(() => (modules ? parseNodes(setModules(dsl, modules.map((m) => m.name))) : null), [dsl, modules]);
  if (!modules || !nodes) return null;

  const names = modules.map((m) => m.name);
  const hidden = new Set(modules.filter((m) => m.hidden).map((m) => m.name));
  const order = drag?.order ?? names;
  const save = (next: string[], off = hidden) => onDslChange(setModules(dsl, next.filter((name) => !off.has(name))));

  const toggle = (name: string) => {
    const off = new Set(hidden);
    if (!off.delete(name)) off.add(name);
    save(names, off);
  };
  const moved = (from: string[], name: string, to: number) => {
    const next = from.filter((other) => other !== name);
    next.splice(to, 0, name);
    return next;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!drag) return;
    const others = [...list.current!.children].filter((row) => (row as HTMLElement).dataset.name !== drag.name);
    const to = others.filter((row) => { const box = row.getBoundingClientRect(); return e.clientY > box.top + box.height / 2; }).length;
    setDrag({ name: drag.name, order: moved(drag.order, drag.name, to) });
  };
  const onPointerUp = () => {
    if (drag && drag.order.join() !== names.join()) save(drag.order);
    setDrag(null);
  };
  const onKeyDown = (e: KeyboardEvent, name: string) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    // Past the hidden ones, which have no place of their own on the page.
    let to = names.indexOf(name) + step;
    while (hidden.has(names[to]!)) to += step;
    if (to >= 0 && to < names.length) save(moved(names, name, to));
  };

  return (
    <ul className="outline" ref={list}>
      {order.map((name) => {
        const node = nodes.get(name);
        const off = hidden.has(name);
        const text = summary(node, data) || (node?.typeName === "Divider" ? "" : name);
        const Icon = ICONS[node?.typeName ?? ""] ?? Square;
        return (
          <li key={name} data-name={name} data-hidden={off || undefined} data-dragging={drag?.name === name || undefined}>
            <button className="grip" aria-label={`移动 ${text || name}`} disabled={off} onKeyDown={(e) => onKeyDown(e, name)}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ name, order: names }); }}
              onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => setDrag(null)}>
              <GripVertical size={14} />
            </button>
            <button className="module" disabled={off} aria-label={text || name} onClick={() => onSelect?.(names.filter((n) => !hidden.has(n)).indexOf(name))}>
              {node?.typeName === "Divider" ? <hr /> : <><Icon size={14} /><span>{text}</span></>}
            </button>
            <button className="eye" aria-label={`${off ? "显示" : "隐藏"} ${text || name}`} onClick={() => toggle(name)}>{off ? <EyeOff size={14} /> : <Eye size={14} />}</button>
          </li>
        );
      })}
    </ul>
  );
}
