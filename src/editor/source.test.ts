import { describe, expect, it } from "vitest";
import { sampleDsl } from "../sample";
import { argument, listItems, modules, outline, replace, setModules, slice, strings, withoutFence } from "./source";

const at = (code: string, id: string, index: number) => { const span = argument(code, id, index); return span && slice(code, span); };

describe("argument", () => {
  it("finds an argument past brackets, quotes and commas in strings", () => {
    const code = 'root = Col([t])\nt = Table(["a, b)", \'c"\'], @Each($data.x, "r", [r.a, r.b]))';
    expect(at(code, "t", 0)).toBe('["a, b)", \'c"\']');
    expect(at(code, "t", 1)).toBe('@Each($data.x, "r", [r.a, r.b])');
    expect(at(code, "t", 2)).toBeNull();
  });
  it("follows a name to its statement, and stops at a circle", () => {
    expect(at('t = Text(intro)\nintro = "hi"', "t", 0)).toBe('"hi"');
    expect(at("t = Text(a)\na = b\nb = a", "t", 0)).toBe("a");
  });
  it("reads statements over several lines, with comments", () => {
    const code = 'root = Col([\n  a, // the "first" ]\n  b\n]) # end\na = Text("x")\nb = Text("y")';
    expect(modules(code)).toEqual(["a", "b"]);
    expect(at(code, "b", 0)).toBe('"y"');
  });
  it("gives null for a program that is still being typed", () => {
    expect(argument('t = Text("ab', "t", 0)).toBeNull();
    expect(argument("t = ", "t", 0)).toBeNull();
  });
});

it("changes one string and leaves the rest as written", () => {
  const code = '# note\nt = Text( "a"  +  $data.x + "b",  "lg" ) // keep';
  const span = strings(code, argument(code, "t", 0)!)[1]!;
  expect(replace(code, span, JSON.stringify('c"\n'))).toBe('# note\nt = Text( "a"  +  $data.x + "c\\"\\n",  "lg" ) // keep');
});

it("lists items only of a list written in place", () => {
  const code = "t = Table(@Each($data.x, \"r\", r.names), [])";
  expect(listItems(code, argument(code, "t", 0))).toBeNull();
  expect(listItems(code, argument(code, "t", 1))).toEqual([]);
});

describe("modules", () => {
  it("does not offer a root with components written in place", () => {
    expect(modules('root = Col([Text("a"), b])\nb = Text("b")')).toBeNull();
  });
  it("hides one in the program itself, and brings it back where it was", () => {
    const names = modules(sampleDsl)!;
    const off = setModules(sampleDsl, names.filter((name) => name !== "lipidTable"));
    expect(off).toContain("lipidTable = Table(");
    expect(outline(off)!.filter((m) => m.hidden)).toEqual([{ name: "lipidTable", hidden: true }]);
    expect(setModules(off, outline(off)!.map((m) => m.name))).toBe(sampleDsl);
  });
  it("counts a hidden card once, without what is inside it", () => {
    const off = setModules(sampleDsl, modules(sampleDsl)!.filter((name) => name !== "goalCard"));
    expect(outline(off)!.filter((m) => m.hidden).map((m) => m.name)).toEqual(["goalCard"]);
  });
  it("can hide them all", () => {
    const off = setModules(sampleDsl, []);
    expect(modules(off)).toEqual([]);
    expect(setModules(off, outline(off)!.map((m) => m.name))).toBe(sampleDsl);
  });
  it("does not take a value for a module", () => {
    expect(outline('root = Col([a])\na = Text("x")\nunused = "text"\n$s = 1\nq = Query("t", {})')).toEqual([{ name: "a", hidden: false }]);
  });
});

it("takes a program out of its fence", () => {
  expect(withoutFence("```openui\nroot = Col([])\n```\n")).toBe("root = Col([])");
  expect(withoutFence("root = Col([])")).toBe("root = Col([])");
});
