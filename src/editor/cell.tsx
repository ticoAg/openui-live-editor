import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { parseInput } from "./bindings";

/**
 * A value edited where it stands. Enter or leaving saves, Escape puts it back. `view` is
 * how it looks until it is clicked, when that is not simply its text: 1,234 or **bold**.
 */
export function Cell({ value, view, numeric, onSave }: { value: unknown; view?: ReactNode; /** An empty value stands for a number. */ numeric?: boolean; onSave(value: string | number | null): void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const text = value == null ? "" : String(value);

  useEffect(() => {
    if (!open || !ref.current) return;
    ref.current.focus();
    window.getSelection()?.selectAllChildren(ref.current);
  }, [open]);

  if (view !== undefined && !open) {
    return <span className="oe-cell" role="textbox" tabIndex={0} onFocus={() => setOpen(true)} onClick={(e) => { e.preventDefault(); setOpen(true); }}>{view}</span>;
  }

  const save = () => {
    const typed = ref.current!.textContent ?? "";
    const next = typed === text ? undefined : parseInput(value == null && numeric ? 0 : value, typed);
    if (next === undefined || next === value) ref.current!.textContent = text;
    else onSave(next);
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") ref.current!.textContent = text;
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    ref.current!.blur();
  };
  // The browser edits the text node itself, so a new value gets a new element.
  return <span key={text} ref={ref} className="oe-cell" role="textbox" contentEditable="plaintext-only" suppressContentEditableWarning onBlur={save} onKeyDown={onKeyDown}>{text}</span>;
}
