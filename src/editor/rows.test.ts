import { describe, expect, it } from "vitest";
import { sampleData, sampleDsl } from "../sample";
import { insertLine, insertRow, isPicked, removeLine, removeRow } from "./rows";
import { items, statements } from "./source";

const list = ["exam_results"];
const doc = { dsl: sampleDsl, data: sampleData as any };

describe("rows of the data", () => {
  it("moves the program's row numbers with the rows they name", () => {
    const less = removeRow(doc, list, 0);
    expect((less.data as any).exam_results).toHaveLength(4);
    expect(less.dsl).toBe(sampleDsl.replaceAll("exam_results[2]", "exam_results[1]").replaceAll("exam_results[4]", "exam_results[3]"));
    const more = insertRow(doc, list, 3, []);
    expect(more.dsl).toBe(sampleDsl.replaceAll("exam_results[4]", "exam_results[5]"));
    expect(removeRow(more, list, 3)).toEqual(doc);
  });
  it("leaves the program alone when nothing it names moves", () => {
    expect(insertRow(doc, list, 5, []).dsl).toBe(sampleDsl);
    expect(removeRow(doc, ["weekly_tasks"], 0).dsl).toBe(sampleDsl);
  });
  it("adds empty values of the same kind", () => {
    expect((insertRow(doc, ["weekly_tasks"], 2, []).data as any).weekly_tasks[2]).toEqual({ week_ending: "", task_progress: "", completion_rate: "", points_log: null });
    expect(insertRow({ dsl: "", data: { a: [] } }, ["a"], 0, ["x", "y"]).data).toEqual({ a: [{ x: null, y: null }] });
  });
  it("knows a row the program names, also by another name, but not one in a text", () => {
    expect([0, 1, 2, 3, 4].map((row) => isPicked(sampleDsl, list, row))).toEqual([false, false, true, false, true]);
    const dsl = 'a = $data.exam_results\nt = Text(a[1].date + "$data.exam_results[0]") // a[3]\nu = Text($data.exam_results_old[2])';
    expect([0, 1, 2, 3].map((row) => isPicked(dsl, list, row))).toEqual([false, true, false, false]);
  });
});

it("adds and removes a row written in the program", () => {
  const code = 't = Table(["x", "y"], [["m", 1], ["n", 2]])';
  const at = (dsl: string) => items(dsl, dsl.indexOf("(", statements(dsl).get("t")![0]))![1]!;
  expect(insertLine(code, at(code), 1, ["m", 1])).toContain('[["m", 1], ["",null], ["n", 2]]');
  expect(insertLine(code, at(code), 0, ["m", 1])).toContain('[["",null], ["m", 1], ["n", 2]]');
  expect(removeLine(code, at(code), 0)).toContain('[["n", 2]]');
  const one = removeLine(code, at(code), 1);
  expect(one).toContain('[["m", 1]]');
  const none = removeLine(one, at(one), 0);
  expect(none).toContain('"y"], [])');
  expect(insertLine(none, at(none), 0, ["x", "y"])).toContain('[["",""]]');
});
