import { useMemo } from "react";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import { Renderer, type OpenUIError } from "@openuidev/react-lang";
import { EditingContext, editableLibrary, type Editing } from "./editable";
import { parseNodes } from "./program";
import "./editor.css";

export type CanvasProps = {
  /** The program, in OpenUI Lang. */
  dsl: string;
  /** What the program reads as $data. */
  data: unknown;
  onDslChange(dsl: string): void;
  onDataChange(data: unknown): void;
  onError?(errors: OpenUIError[]): void;
};

/** The rendered program. Clicking a text or a table cell edits it, in the program or in the data, wherever it is kept. */
export function Canvas({ dsl, data, onDslChange, onDataChange, onError }: CanvasProps) {
  const nodes = useMemo(() => parseNodes(dsl), [dsl]);
  const editing = useMemo<Editing>(() => ({ dsl, data, nodes, onDslChange, onDataChange }), [dsl, data, nodes, onDslChange, onDataChange]);
  const initialState = useMemo(() => ({ $data: data }), [data]);
  return (
    <ThemeProvider mode="light">
      <EditingContext.Provider value={editing}>
        <Renderer response={dsl} library={editableLibrary} isStreaming={false} initialState={initialState} onError={onError} />
      </EditingContext.Provider>
    </ThemeProvider>
  );
}
