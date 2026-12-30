import { useCallback, useMemo, useState } from "react";

type History<T> = { past: T[]; present: T; future: T[]; tag?: string; at: number };

const LIMIT = 200;
const PAUSE = 1000;

/** State with undo. Changes with the same tag, close together, are one step: typing in a text box. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState<History<T>>({ past: [], present: initial, future: [], at: 0 });
  const change = useCallback((update: (present: T) => T, tag?: string) => {
    const at = Date.now();
    setState((s) => {
      const present = update(s.present);
      if (present === s.present) return s;
      const joins = tag !== undefined && tag === s.tag && at - s.at < PAUSE;
      return { past: joins ? s.past : [...s.past, s.present].slice(-LIMIT), present, future: [], tag, at };
    });
  }, []);
  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future], at: 0 } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0]!, future: s.future.slice(1), at: 0 } : s)), []);
  return useMemo(() => ({ present: state.present, change, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 }), [state, change, undo, redo]);
}
