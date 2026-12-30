import { useEffect, useRef, useState } from "react";
import { Download, FolderOpen } from "lucide-react";

type Props = {
  title: string;
  value: string;
  fileName: string;
  accept: string;
  /** false when the text cannot be used yet; it then stays in the box only. */
  onChange(text: string): boolean;
  /** A file's text, by its name. false when it cannot be used. */
  onOpen(text: string, fileName: string): boolean;
  onDownload(): void;
  errors?: string[];
};

/** One of the two inputs as text. */
export function SourcePane({ title, value, fileName, accept, onChange, onOpen, onDownload, errors = [] }: Props) {
  const file = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(value);
  const [invalid, setInvalid] = useState(false);
  const sent = useRef(value);
  // The value changed somewhere else: on the page, by undo, or with a file.
  useEffect(() => {
    if (value === sent.current) return;
    sent.current = value;
    setDraft(value);
    setInvalid(false);
  }, [value]);

  return (
    <section className="source" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button aria-label={`打开 ${title}`} title="打开" onClick={() => file.current!.click()}><FolderOpen size={16} /></button>
        <button aria-label={`下载 ${fileName}`} title="下载" disabled={invalid} onClick={onDownload}><Download size={16} /></button>
        <input ref={file} type="file" accept={accept} hidden onChange={async (e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (!picked) return;
          const text = await picked.text();
          const ok = onOpen(text, picked.name);
          if (!ok) setDraft(text);
          setInvalid(!ok);
        }} />
      </header>
      <textarea aria-label={title} spellCheck={false} value={draft} aria-invalid={invalid || undefined} onChange={(e) => {
        const text = e.target.value;
        setDraft(text);
        sent.current = text;
        const ok = onChange(text);
        setInvalid(!ok);
      }} />
      {errors.length > 0 && <ul className="errors" role="alert">{errors.map((error) => <li key={error}>{error}</li>)}</ul>}
    </section>
  );
}
