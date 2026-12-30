import { useCallback, useMemo } from "react";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import { Renderer, type OpenUIError } from "@openuidev/react-lang";
import { withPaths } from "./bindings";
import { compile } from "./compile";
import { EditingContext, editableLibrary, isComponent, type Change, type Editing } from "./editable";
import "./editor.css";

export type CanvasProps = {
  /** The program, in OpenUI Lang. */
  dsl: string;
  /** What the program reads as $data. */
  data: unknown;
  /** What an edit changed: one of the two, or both when a row's place in the data matters to the program. */
  onChange(change: Change): void;
  onError?(errors: OpenUIError[]): void;
};

/** An error as the author's own program has it: `compile` gave each component one argument more. */
const asWritten = (error: OpenUIError): OpenUIError =>
  error.code === "excess-args" ? { ...error, message: error.message.replace(/(takes |got )(\d+)/g, (_, word, n) => word + (Number(n) - 1)) } : error;

/** The rendered program. Clicking a text or a table cell edits it, in the program or in the data, wherever it is kept. */
export function Canvas({ dsl, data, onChange, onError }: CanvasProps) {
  const { rendered, calls } = useMemo(() => compile(dsl, isComponent), [dsl]);
  const editing = useMemo<Editing>(() => ({ dsl, data, calls, onChange }), [dsl, data, calls, onChange]);
  const initialState = useMemo(() => ({ $data: withPaths(data) }), [data]);
  const report = useCallback((errors: OpenUIError[]) => onError?.(errors.map(asWritten)), [onError]);
  return (
    <ThemeProvider mode="light">
      <EditingContext.Provider value={editing}>
        <Renderer response={rendered} library={editableLibrary} isStreaming={false} initialState={initialState} onError={report} />
      </EditingContext.Provider>
    </ThemeProvider>
  );
}
