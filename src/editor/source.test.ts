import { describe, expect, it } from "vitest";
import { sampleDsl } from "../sample";
import { arrange, canHide, items, listItems, outline, replace, resolve, slice, statements, strings, toggle, withoutFence, type Span } from "./source";

const argument = (code: string, id: string, index: number): Span | null => {
  const call = statements(code).get(id);
  const span = call && items(code, code.indexOf("(", call[0]))?.[index];
  return span ? resolve(code, span) : null;
};
const at = (code: string, id: string, index: number) => { const span = argument(code, id, index); return span && slice(code, span); };
const modules = (code: string) => outline(code)?.filter((m) => !m.hidden).map((m) => m.source);
const hidden = (code: string) => outline(code)!.filter((m) => m.hidden).map((m) => m.source);
const flip = (code: string, key: string) => toggle(code, outline(code)!, key);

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
  it("hides one in the program itself, and brings it back where it was", () => {
    const off = flip(sampleDsl, "lipidTable");
    expect(off).toContain("lipidTable = Table(");
    expect(hidden(off)).toEqual(["lipidTable"]);
    expect(flip(off, "lipidTable")).toBe(sampleDsl);
  });
  it("counts a hidden card once, without what is inside it", () => {
    expect(hidden(flip(sampleDsl, "goalCard"))).toEqual(["goalCard"]);
  });
  it("can hide them all", () => {
    let code = sampleDsl;
    for (const name of modules(sampleDsl)!) code = flip(code, name);
    expect(modules(code)).toEqual([]);
    expect(arrange(code, outline(code)!.map((m) => ({ ...m, hidden: false })))).toBe(sampleDsl);
  });
  it("does not take a value for a module", () => {
    expect(outline('root = Col([a])\na = Text("x")\nunused = "text"\n$s = 1\nq = Query("t", {})')).toEqual([{ key: "a", source: "a", hidden: false }]);
  });
  it("reorders components written in place, two alike too, and keeps the lines", () => {
    const code = 'root = Col([\n  Text("a"), // first\n  Divider(),\n  Divider()\n])';
    const list = outline(code)!;
    expect(list.map((m) => m.key)).toEqual(['Text("a")', "Divider()", "Divider()#1"]);
    expect(arrange(code, [list[1]!, list[2]!, list[0]!])).toBe('root = Col([\n  Divider(), // first\n  Divider(),\n  Text("a")\n])');
  });
  it("names components written in place before it hides one", () => {
    const code = 'root = Col([Text("a"), Divider(), Text("b")], 8)\ntext1 = "taken"';
    const off = flip(code, 'Text("a")');
    expect(off).toBe('root = Col([divider1, text3], 8)\ntext1 = "taken"\ntext2 = Text("a")\ndivider1 = Divider()\ntext3 = Text("b")');
    expect(modules(flip(off, "text2"))).toEqual(["text2", "divider1", "text3"]);
  });
  it("cannot hide what is not a component", () => {
    expect(outline('root = Col([@Each($data.x, "r", Text(r.a))])')!.map(canHide)).toEqual([false]);
  });
});

it("takes a program out of its fence", () => {
  expect(withoutFence("```openui\nroot = Col([])\n```\n")).toBe("root = Col([])");
  expect(withoutFence("root = Col([])")).toBe("root = Col([])");
});
