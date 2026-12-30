import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { parseInput } from "./bindings";

type Save = (value: string | number | null) => void;

/** A click on a text edits it: it does not also open the link, turn the card or press the button it is in. */
const own = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };

/**
 * A value edited where it stands. Enter or leaving saves, Escape puts it back. `view` is
 * how it looks until it is clicked, when that is not simply its text: 1,234 or **bold**.
 */
export function Cell({ value, view, numeric, onSave }: { value: unknown; view?: ReactNode; /** An empty value stands for a number. */ numeric?: boolean; onSave: Save }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const text = value == null ? "" : String(value);

  useEffect(() => {
    if (!open || !ref.current) return;
    ref.current.focus();
    window.getSelection()?.selectAllChildren(ref.current);
  }, [open]);

  if (view !== undefined && !open) {
    return <span className="oe-cell" role="textbox" tabIndex={0} onFocus={() => setOpen(true)} onClick={(e) => { own(e); setOpen(true); }}>{view}</span>;
  }

  const save = () => {
    const typed = ref.current!.textContent ?? "";
    const next = typed === text ? undefined : parseInput(value == null && numeric ? 0 : value, typed);
    if (next === undefined || next === value) ref.current!.textContent = text;
    else onSave(next);
    setOpen(false);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") ref.current!.textContent = text;
    if (e.key !== "Enter" && e.key !== "Escape") return;
    e.preventDefault();
    ref.current!.blur();
  };
  // The browser edits the text node itself, so a new value gets a new element.
  return <span key={text} ref={ref} className="oe-cell" role="textbox" contentEditable="plaintext-only" suppressContentEditableWarning onBlur={save} onKeyDown={onKeyDown} onClick={own}>{text}</span>;
}

/** A longer text with its own layout, edited as written. Leaving or Ctrl+Enter saves; Enter is a new line. */
export function Block({ value, view, onSave }: { value: string; view: ReactNode; onSave: Save }) {
  const [open, setOpen] = useState(false);
  const cancelled = useRef(false);
  if (!open) {
    return <div className="oe-cell oe-block" role="textbox" tabIndex={0} onFocus={() => setOpen(true)} onClick={(e) => { own(e); setOpen(true); }}>{view}</div>;
  }
  return (
    <textarea className="oe-source" autoFocus defaultValue={value} rows={value.split("\n").length} onClick={own}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") cancelled.current = true;
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) e.currentTarget.blur();
      }}
      onBlur={(e) => {
        if (!cancelled.current && e.target.value !== value) onSave(e.target.value);
        cancelled.current = false;
        setOpen(false);
      }} />
  );
}
