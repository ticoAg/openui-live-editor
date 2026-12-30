import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { Plus, Trash2 } from "lucide-react";

export type RowActions = { /** Missing where a new row would not stay in its place. */ insert?(at: number): void; remove(at: number): void; canRemove(at: number): boolean };

/** A table with buttons beside the row under the pointer, or the one being edited. Without actions, only the table. */
export function Rows({ count, actions, children }: { count: number; actions: RowActions | null; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const added = useRef<number | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [place, setPlace] = useState({ top: 0, height: 0 });
  // An empty table keeps its button, beside the header.
  const row = count === 0 ? -1 : active !== null && active < count ? active : null;
  const lines = () => box.current!.querySelectorAll<HTMLElement>("tr");

  useLayoutEffect(() => {
    if (row === null) return;
    const line = lines()[row + 1]!.getBoundingClientRect();
    const top = line.top - box.current!.getBoundingClientRect().top;
    setPlace((now) => (now.top === top && now.height === line.height ? now : { top, height: line.height }));
  });
  useEffect(() => {
    if (added.current === null) return;
    lines()[added.current + 1]?.querySelector<HTMLElement>(".oe-cell")?.focus();
    added.current = null;
  }, [count]);

  const follow = (e: SyntheticEvent) => {
    const line = (e.target as HTMLElement).closest("tr");
    const index = line ? [...lines()].indexOf(line) - 1 : -1;
    if (index >= 0) setActive(index);
  };
  return (
    <div className="oe-rows" ref={box} onPointerOver={follow} onFocus={follow} onPointerLeave={(e) => { if (e.pointerType === "mouse" && !box.current!.contains(document.activeElement)) setActive(null); }}
      onBlur={(e) => { if (!box.current!.contains(e.relatedTarget)) setActive(null); }}>
      {children}
      {actions && row !== null && (
        <div className="oe-row-actions" style={place}>
          {row >= 0 && <button aria-label="删除这一行" title={actions.canRemove(row) ? "删除" : "文案正在引用这一行"} disabled={!actions.canRemove(row)} onClick={() => { setActive(null); actions.remove(row); }}><Trash2 size={14} /></button>}
          {actions.insert && <button aria-label="在下方加一行" title="加一行" onClick={() => { added.current = row + 1; setActive(row + 1); actions.insert!(row + 1); }}><Plus size={14} /></button>}
        </div>
      )}
    </div>
  );
}
