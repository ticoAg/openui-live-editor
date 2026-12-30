import { useCallback, useEffect, useRef, useState } from "react";
import type { OpenUIError } from "@openuidev/react-lang";
import { Code, PanelLeft, Redo2, Undo2 } from "lucide-react";
import { Canvas, Outline, useHistory } from "./editor";
import { withoutFence } from "./editor/source";
import { sampleData, sampleDsl } from "./sample";
import { SourcePane } from "./source-pane";

const wide = () => window.innerWidth >= 1000;

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** The text as JSON, or undefined. */
function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { return undefined; }
}

export function App() {
  const { present, change, undo, redo, canUndo, canRedo } = useHistory({ dsl: sampleDsl, data: sampleData as unknown });
  const { dsl, data } = present;
  const [names, setNames] = useState({ dsl: "report.openui", data: "data.json" });
  const [panes, setPanes] = useState({ outline: wide(), source: false });
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(present);
  const page = useRef<HTMLElement>(null);

  const setDsl = useCallback((next: string, tag?: string) => change((doc) => (next === doc.dsl ? doc : { ...doc, dsl: next }), tag), [change]);
  const setData = useCallback((next: unknown, tag?: string) => change((doc) => (next === doc.data ? doc : { ...doc, data: next }), tag), [change]);
  const onDslChange = useCallback((next: string) => setDsl(next), [setDsl]);
  const onDataChange = useCallback((next: unknown) => setData(next), [setData]);
  const onError = useCallback((list: OpenUIError[]) => setErrors([...new Set(list.map((e) => (e.statementId ? `${e.statementId}: ${e.message}` : e.message)))]), []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      // While a text is being typed, undo belongs to the browser.
      if (!(e.metaKey || e.ctrlKey) || target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo(); else undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const unsaved = dsl !== saved.dsl || data !== saved.data;
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const select = (index: number) => {
    const blocks = page.current?.querySelector(".openui-intelligent-col")?.children;
    blocks?.[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (!wide()) setPanes((p) => ({ ...p, outline: false }));
  };

  return (
    <div className="app">
      <nav>
        <button aria-label="模块" title="模块" aria-pressed={panes.outline} onClick={() => setPanes((p) => ({ source: wide() && p.source, outline: !p.outline }))}><PanelLeft size={18} /></button>
        <button aria-label="撤销" title="撤销" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></button>
        <button aria-label="重做" title="重做" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></button>
        <button aria-label="源码" title="源码" aria-pressed={panes.source} onClick={() => setPanes((p) => ({ outline: wide() && p.outline, source: !p.source }))}><Code size={18} /></button>
      </nav>
      <div className="panes">
        {panes.outline && <aside className="left"><Outline dsl={dsl} data={data} onDslChange={onDslChange} onSelect={select} /></aside>}
        <main ref={page}><article><Canvas dsl={dsl} data={data} onDslChange={onDslChange} onDataChange={onDataChange} onError={onError} /></article></main>
        {panes.source && (
          <aside className="right">
            <SourcePane title="DSL" value={dsl} fileName={names.dsl} accept=".openui,.txt,.md,text/plain" errors={errors}
              onChange={(text) => { setDsl(withoutFence(text), "dsl"); return true; }}
              onOpen={(text, name) => { setDsl(withoutFence(text)); setNames((n) => ({ ...n, dsl: name })); return true; }}
              onDownload={() => { download(names.dsl, dsl, "text/plain"); setSaved((s) => ({ ...s, dsl })); }} />
            <DataPane data={data} name={names.data} onChange={setData} onOpen={(next, name) => { setData(next); setNames((n) => ({ ...n, data: name })); }}
              onDownload={() => setSaved((s) => ({ ...s, data }))} />
          </aside>
        )}
      </div>
    </div>
  );
}

function DataPane({ data, name, onChange, onOpen, onDownload }: { data: unknown; name: string; onChange(data: unknown, tag: string): void; onOpen(data: unknown, name: string): void; onDownload(): void }) {
  // The text as typed, while it still means the same data.
  const typed = useRef<{ data: unknown; text: string } | null>(null);
  const text = typed.current?.data === data ? typed.current!.text : JSON.stringify(data, null, 2);
  const take = (next: string, send: (data: unknown) => void) => {
    const parsed = parseJson(next);
    if (parsed === undefined) return false;
    typed.current = { data: parsed, text: next };
    send(parsed);
    return true;
  };
  return (
    <SourcePane title="$data" value={text} fileName={name} accept=".json,application/json"
      onChange={(next) => take(next, (parsed) => onChange(parsed, "data"))}
      onOpen={(next, file) => take(next, (parsed) => onOpen(parsed, file))}
      onDownload={() => { download(name, text, "application/json"); onDownload(); }} />
  );
}
