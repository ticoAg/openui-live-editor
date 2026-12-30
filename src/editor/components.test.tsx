import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Canvas } from "./canvas";

let root: Root;
let page: HTMLElement;
let now: { dsl: string; data: any };
let errors: string[];

const start = { s: "SS", n: 5, md: "# Head\n\nbody", tags: ["t1", "t2"], rows: [{ a: "R2", b: "B2", n: 2 }, { a: "R1", b: "B1", n: 1 }, { a: "R3", b: "B3", n: 3, sub: [{ c: "deep" }] }] };

function Host({ dsl }: { dsl: string }) {
  const [doc, setDoc] = useState({ dsl, data: start as unknown });
  now = doc;
  return <Canvas {...doc} onChange={(change) => setDoc((d) => ({ ...d, ...change }))} onError={(list) => { errors = list.map((e) => e.message); }} />;
}
const show = (dsl: string) => act(async () => root.render(<Host dsl={dsl} />));
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  errors = [];
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
});
afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals(); });

/** Clicks the text that reads `from`, types `to` and leaves. */
async function edit(from: string, to: string) {
  const cell = [...page.querySelectorAll<HTMLElement>(".oe-cell")].find((el) => el.textContent === from);
  if (!cell) throw new Error(`"${from}" cannot be edited in: ${page.textContent}`);
  const parent = cell.parentElement!;
  const nth = [...parent.children].indexOf(cell);
  await act(async () => cell.focus());
  const open = parent.children[nth] as HTMLElement;
  await act(async () => {
    open.focus();
    if (open instanceof HTMLTextAreaElement) open.value = to; else open.textContent = to;
    open.blur();
  });
}
const row = (i: number, change: object) => ({ ...start, rows: start.rows.map((r, n) => (n === i ? { ...r, ...change } : r)) });

describe("written in the program", () => {
  it.each([
    ["in place", 'Card([Text("AA")])', "AA"],
    ["Badge", 'Badge("AA", "success", "check")', "AA"],
    ["Link", 'Link("AA", "https://a.example")', "AA"],
    ["Quote", 'Quote("AA", "BB")', "AA"],
    ["Quote's cite", 'Quote("BB", "AA")', "AA"],
    ["Markdown", 'Markdown("AA")', "AA"],
    ["List", 'List(["BB", "AA"], "number")', "AA"],
    ["ListItem", 'List([ListItem("AA", "BB", "09:00")])', "AA"],
    ["ListItem's description", 'List([ListItem("BB", "AA")])', "AA"],
    ["Text with a Badge", 'Text(["AA", Badge("BB")])', "AA"],
    ["Badge in a Text", 'Text(["BB", Badge("AA")])', "AA"],
    ["Badge in a table", 'Table(["h"], [[Badge("AA")], ["BB"]])', "AA"],
    ["a text all cards share", 'Grid(@Each($data.rows, "r", Card([Text("AA" + r.a)])))', "AA"],
    ["Text in a Flashcard", 'Flashcard([Text("AA")], "BB")', "AA"],
  ])("%s", async (_, written, text) => {
    await show(`root = Col([x]) # keep\nx = ${written}`);
    await edit(text, 'C"C');
    expect(now).toEqual({ dsl: `root = Col([x]) # keep\nx = ${written.replace(`"${text}"`, '"C\\"C"')}`, data: start });
    expect(page.textContent).toContain('C"C');
    expect(errors).toEqual([]);
  });
});

describe("read from the data", () => {
  it.each([
    ["Badge", "Badge($data.s)", "SS", { ...start, s: "CC" }],
    ["List of values", "List($data.tags)", "t2", { ...start, tags: ["t1", "CC"] }],
    ["List made with @Each", 'List(@Each($data.rows, "r", r.a + "!"))', "R1", row(1, { a: "CC" })],
    ["ListItem of values", 'List(@Each($data.tags, "t", ListItem(t)))', "t2", { ...start, tags: ["t1", "CC"] }],
    ["ListItem of rows", 'List(@Each($data.rows, "r", ListItem(r.a, r.b)))', "B1", row(1, { b: "CC" })],
    ["cards", 'Grid(@Each($data.rows, "r", Card([Title(r.a), Text("x" + r.b)])))', "B1", row(1, { b: "CC" })],
    ["cards, sorted", 'Grid(@Each(@Sort($data.rows, "n"), "r", Card([Title(r.a)])))', "R1", row(1, { a: "CC" })],
    ["Table, sorted", 'Table(["h"], @Each(@Sort($data.rows, "n"), "r", [r.a]))', "R1", row(1, { a: "CC" })],
    ["Table, filtered", 'Table(["h"], @Each(@Filter($data.rows, "n", ">", 2), "r", [r.a]))', "R3", row(2, { a: "CC" })],
    ["Badge in a table", 'Table(["h"], @Each($data.rows, "r", [Badge(r.a)]))', "R3", row(2, { a: "CC" })],
    ["an @Each in another", 'Col(@Each($data.rows, "r", Col(@Each(r.sub, "q", Text(q.c)))))', "deep", row(2, { sub: [{ c: "CC" }] })],
  ])("%s", async (_, written, text, data) => {
    const dsl = `root = Col([${written}])`;
    await show(dsl);
    await edit(text, "CC");
    expect(now).toEqual({ dsl, data });
    expect(page.textContent).toContain("CC");
    expect(errors).toEqual([]);
  });

  it("Markdown, as written, over several lines", async () => {
    await show("root = Col([Markdown($data.md)])");
    expect(page.textContent).toContain("body");
    await act(async () => page.querySelector<HTMLElement>(".oe-block")!.focus());
    const box = page.querySelector("textarea")!;
    expect(box.value).toBe(start.md);
    await act(async () => { box.value = "# New\n\n- one"; box.blur(); });
    expect(now.data.md).toBe("# New\n\n- one");
  });
});

it("does not guess between two equal values", async () => {
  await show('root = Col([List(@Each(@Sort($data.rows, "n"), "r", ListItem("same")))])\n$x = 1');
  await edit("same", "other");
  expect(page.textContent).toBe("otherotherother");
});

it("removes a row from a sorted table, and does not offer to add one", async () => {
  await show('root = Col([Table(["h"], @Each(@Sort($data.rows, "n"), "r", [r.a])), Text($data.rows[2].b)])');
  const at = (i: number) => page.querySelector("table")!.rows[i]!.cells[0]!.querySelector<HTMLElement>(".oe-cell")!;
  await act(async () => at(1).focus());
  expect(page.querySelector('[aria-label="在下方加一行"]')).toBeNull();
  await act(async () => page.querySelector<HTMLElement>('[aria-label="删除这一行"]')!.click());
  expect(now.data.rows.map((r: any) => r.a)).toEqual(["R2", "R3"]);
  expect(now.dsl).toContain("$data.rows[1].b");
  expect(page.textContent).toBe("hR2R3B3");
});

it("reports mistakes as they are in the author's program", async () => {
  await show('root = Col([Divider(1, 2), Text("a", "huge")])');
  expect(errors.join("\n")).toMatch(/Divider takes 0 .*got 2/);
  expect(errors.join("\n")).not.toContain("oeSource");
});

it("shows a program that is still being typed", async () => {
  await show('root = Col([a, b])\na = Text("done")\nb = Card([Text("hal');
  expect(page.textContent).toBe("donehal");
});
