import { expect, it } from "vitest";
import { adapt } from "../../../src/pipeline/questions/math/adapt.ts";
import type { Track } from "../../../src/pipeline/questions/math/generate.ts";
import { matchSkills } from "../../../src/pipeline/questions/math/match.ts";
import type { NumberDraft, QuestionTopic } from "../../../src/pipeline/questions/types.ts";
import { publishMath } from "./math.ts";

function draft(stem: string, key: number, unit = ""): NumberDraft {
  return {
    stem,
    type: "number",
    explanation: "Explanation",
    numberKey: {
      formula: "a",
      unit,
      variants: [{ key, givens: { a: key } }],
      template: stem,
      tolerance: 0,
    },
    plan: {
      type: "number",
      form: null,
      id: "plan",
      atomIds: ["id1"],
      sources: [],
      contrast: null,
      disputed: false,
    },
  };
}

function topic(name: string): QuestionTopic {
  return {
    id: "lesson-name",
    type: "concept",
    name,
    learnerCan: null,
    atoms: [{ id: "id1", kind: "fact", statement: "Lesson fact", notation: null, status: "kept" }],
  };
}
function run(label: string, bank: NumberDraft[] = [], reserved: string[] = []) {
  const files = new Map<string, unknown>();
  publishMath(
    {
      write: (name, value) => files.set(name, value),
      writeText: (name, value) => files.set(name, value),
      log: () => {},
    },
    [topic(label)],
    reserved,
    bank,
  );
  const json = files.get("lesson.math.json") as { tracks: Track[] } | undefined;
  return { files, tracks: json?.tracks, html: String(files.get("lesson.math.html")) };
}

it("matches procedural objectives and skips unrelated or unsupported topics", () => {
  expect(matchSkills("Add and subtract fractions with unlike denominators")).toEqual([
    "add",
    "subtract",
  ]);
  expect(matchSkills("Solving equations with variables on both sides")).toEqual(["both"]);
  expect(matchSkills("Solve equations with parentheses")).toEqual(["distribute"]);
  expect(matchSkills("Find a percentage of a number")).toEqual(["percent"]);
  for (const t of [
    "Echoes",
    "Compare fractions",
    "Graphing linear equations",
    "Solve one-step linear equations",
    "Add fractions with like denominators",
    "Quadratic equations",
  ])
    expect(run(t).files.size).toBe(0);
});
it("adopts verified numeric questions only on complete and exact matches", () => {
  expect(adapt(draft("Solve for x: 3x − 7 = 11", 6), "b1")).toMatchObject({
    skill: "linear",
    problem: { bankId: "b1", answer: "6" },
  });
  expect(adapt(draft("Calculate 1/2 × 1/5", 0.1), "b2")?.skill).toBe("multiply");
  for (const d of [
    draft("Solve 2x+4=12", 7),
    draft("5% of 20", 1, "cm"),
    draft("Round 5% of 20", 1),
    draft("5% of 2 0", 1),
    draft("1/0 + 1/2", 0),
  ])
    expect(adapt(d, "b")).toBeNull();
});
it("exports offline practice with bank IDs, excludes held-out and repeated expressions and keeps topic data out of the page", () => {
  const { tracks, html, files } = run(
    "Two-step equations",
    [draft("Solve for x: 7x − 6 = 29", 5)],
    ["Solve 2x + 4 = 12 for x."],
  );
  expect([...files.keys()]).toEqual(["lesson.math.json", "lesson.math.html"]);
  const track = tracks?.[0];
  expect(track).toMatchObject({ topicId: "lesson-name", atomIds: ["id1"], skill: "linear" });
  expect(track?.problems[0]).toMatchObject({ answer: "5", bankId: "b1" });
  expect(track?.problems.length).toBe(12);
  expect(track?.problems.some((p) => p.expression === "2x + 4 = 12")).toBe(false);
  expect(html).not.toContain("lesson-name");
  expect(html).not.toContain("__DATA__");
  expect(html).not.toContain("import {");
  expect(html).toContain("7x − 6 = 29");
  expect(run("Fractions", [draft("Solve 2x+4=12", 4)], ["Find x in 2x + 4 = 12"]).files.size).toBe(
    0,
  );
});
