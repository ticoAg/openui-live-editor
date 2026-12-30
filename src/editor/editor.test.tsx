import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleData, sampleDsl } from "../sample";
import { Canvas } from "./canvas";
import { parseInput, segments } from "./bindings";

let root: Root;
let page: HTMLElement;
let now: { dsl: string; data: any };

function Host(start: { dsl: string; data: unknown }) {
  const [dsl, setDsl] = useState(start.dsl);
  const [data, setData] = useState(start.data);
  now = { dsl, data };
  return <Canvas dsl={dsl} data={data} onChange={(next) => { if (next.dsl !== undefined) setDsl(next.dsl); if ("data" in next) setData(next.data); }} />;
}
const show = (dsl: string, data: unknown) => act(async () => root.render(<Host dsl={dsl} data={data} />));

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  page = document.body.appendChild(document.createElement("div"));
  root = createRoot(page);
});
afterEach(async () => { await act(async () => root.unmount()); page.remove(); vi.unstubAllGlobals(); });

const cells = () => [...page.querySelectorAll<HTMLElement>(".oe-cell")];
const find = (text: string) => cells().find((cell) => cell.textContent === text)!;
/** Clicks a value, types over it and leaves. */
async function type(cell: HTMLElement, text: string) {
  const parent = cell.parentElement!;
  const nth = [...parent.children].indexOf(cell);
  await act(async () => cell.focus());
  const open = parent.children[nth] as HTMLElement;
  await act(async () => { open.focus(); open.textContent = text; open.blur(); });
}

it("shows the program with its data", async () => {
  await show(sampleDsl, sampleData);
  expect(page.textContent).toContain("糖化血红蛋白从 2023-05-15 的 7.8% 降至 2025-05-14 的 6.4%。");
  expect(page.querySelectorAll("table")).toHaveLength(6);
});

it("writes a table cell to the data, and the text that reads it follows", async () => {
  await show(sampleDsl, sampleData);
  await type(find("6.4"), "6.1"); // the summary's own 6.4 comes first
  expect(now.data.exam_results[4].hba1c_pct).toBe(6.1);
  const table = page.querySelectorAll("table")[1]!;
  expect(table.rows[5]!.cells[1]!.textContent).toBe("6.1");
  await type(table.rows[5]!.cells[1]!.querySelector<HTMLElement>(".oe-cell")!, "5.9");
  expect(page.textContent).toContain("2025-05-14 的 5.9%");
  expect(now.dsl).toBe(sampleDsl);
  expect(sampleData.exam_results[4]!.hba1c_pct).toBe(6.4);
});

it("writes a title, a fixed part of a text and a column to the program", async () => {
  await show(sampleDsl, sampleData);
  await type(find("日常监测"), '每日 "监测"');
  await type(find("% 降至 "), "% 变为 ");
  await type(find("腰围(cm)"), "腰围");
  expect(now.dsl).toBe(sampleDsl.replace('Text("日常监测"', 'Text("每日 \\"监测\\""').replace('"% 降至 "', '"% 变为 "').replace('"腰围(cm)"', '"腰围"'));
  expect(now.data).toBe(sampleData);
  expect(page.textContent).toContain('每日 "监测"');
});

it("keeps number columns on the right and refuses a word in them", async () => {
  await show(sampleDsl, sampleData);
  const cell = page.querySelector("table")!.rows[1]!.cells[1]!;
  expect(cell.className).toContain("align-right");
  await type(cell.querySelector<HTMLElement>(".oe-cell")!, "abc");
  expect(cell.textContent).toBe("138");
  expect(now.data).toBe(sampleData);
});

it("leaves computed values alone", async () => {
  await show('root = Col([a, b, c])\na = Text("平均 " + @Avg($data.n) + "！")\nb = Text($data.n[0] + $data.n[1])\nc = Text($data.gone.x)', { n: [1, 2] });
  expect(page.textContent).toContain("平均 1.5！");
  expect(page.textContent).toContain("3");
  expect(cells()).toHaveLength(0);
});

it("edits a table written in the program, and several fields in one cell", async () => {
  await show('root = Col([a, b])\na = Table(["x", "y"], [["m", 1], ["n", 2]])\nb = Table(["bp"], @Each($data.rows, "r", [r.hi + "/" + r.lo + " mmHg"]))', { rows: [{ hi: 130, lo: 80 }] });
  await type(find("2"), "5");
  await type(find("m"), "k");
  expect(now.dsl).toContain('[["k", 1], ["n", 5]]');
  await type(find("80"), "85");
  expect(now.data).toEqual({ rows: [{ hi: 130, lo: 85 }] });
  expect(page.textContent).toContain("130/85 mmHg");
});

it("adds a row to type into, and removes one from everything that shows it", async () => {
  await show(sampleDsl, sampleData);
  const table = (n: number) => page.querySelectorAll("table")[n]!;
  const press = async (n: number, row: number, label: string) => {
    await act(async () => { table(n).rows[row]!.cells[0]!.querySelector<HTMLElement>(".oe-cell")!.focus(); });
    await act(async () => table(n).closest(".oe-rows")!.querySelector<HTMLElement>(`[aria-label="${label}"]`)!.click());
  };
  await press(4, 3, "在下方加一行");
  expect(document.activeElement).toBe(table(4).rows[4]!.cells[0]!.querySelector(".oe-cell"));
  expect(now.data.daily_measurements[3]).toEqual({ date: "", weight_kg: null, waist_cm: null });
  await press(0, 1, "删除这一行");
  expect([0, 1, 2].map((n) => table(n).rows.length)).toEqual([5, 5, 5]);
  expect(page.textContent).toContain("从 2023-05-15 的 7.8% 降至 2025-05-14 的 6.4%。");
  await press(0, 2, "删除这一行"); // the summary reads this one
  expect(table(0).rows).toHaveLength(5);
});

it("shows marks as the library does, and edits them as written", async () => {
  await show('root = Col([a, b])\na = Title("一个 **重点**")\nb = Table(["n"], @Each($data.rows, "r", [r.n]))', { rows: [{ n: 12345 }] });
  expect(page.querySelector("strong")!.textContent).toBe("重点");
  await type(find("12,345"), "12,346");
  expect(now.data).toEqual({ rows: [{ n: 12346 }] });
  await act(async () => find("一个 重点").focus());
  expect(find("一个 **重点**")).toBeTruthy();
});

it("reads what is typed as the kind of value it replaces", () => {
  expect(parseInput(1, " 2.5 ")).toBe(2.5);
  expect(parseInput(1, "")).toBeNull();
  expect(parseInput(1, "高")).toBeUndefined();
  expect(parseInput(null, "3")).toBe(3);
  expect(parseInput(null, "无")).toBe("无");
  expect(parseInput("1类", "2")).toBe("2");
  expect(segments("a", {})).toEqual([{ literal: "a" }]);
});
