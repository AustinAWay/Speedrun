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
async function run(label: string, bank: NumberDraft[] = [], reserved: string[] = []) {
  const files = new Map<string, unknown>();
  await publishMath(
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

it("matches procedural objectives and skips unrelated or unsupported topics", async () => {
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
    expect((await run(t)).files.size).toBe(0);
});
it("adopts verified numeric questions only on complete and exact matches", async () => {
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
it("exports offline practice with bank IDs, excludes held-out and repeated expressions and keeps topic data out of the page", async () => {
  const { tracks, html, files } = await run(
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
  expect(
    (await run("Fractions", [draft("Solve 2x+4=12", 4)], ["Find x in 2x + 4 = 12"])).files.size,
  ).toBe(0);
});

it("reconstructs approved arithmetic variants and filters both practice and probe inputs", async () => {
  const seed = draft("Solve 3(x-2)+5=2x+9", 10);
  const question: NumberDraft = {
    ...seed,
    numberKey: {
      ...seed.numberKey,
      template: "Solve 3(x-2)+5=2x+{b}",
      variants: [
        { givens: { b: 9 }, key: 10 },
        { givens: { b: 11 }, key: 12 },
        { givens: { b: 12 }, key: 13 },
        { givens: { b: 20 }, key: -1 },
      ],
    },
  };
  const { tracks, html } = await run(
    "Balancing an equation",
    [question],
    ["Solve 3(x-2)+5=2x+12."],
  );
  const track = tracks?.[0];
  expect(track?.problems.slice(0, 2)).toMatchObject([
    { bankId: "b1", answer: "10" },
    { bankId: "b1", variant: 2, answer: "12" },
  ]);
  const accepted = track?.problems.filter((q) => q.bankId);
  expect(accepted).toHaveLength(2);
  expect(track?.problems.every((q) => q.probeSources !== undefined)).toBe(true);
  expect(html).not.toContain("3(x−2)+5=2x+12");
  expect(html).not.toContain('"routes":[');
});

it("retains every matched topic and its approved questions when they teach the same skill", async () => {
  const left = topic("Two-step equations"),
    right = { ...topic("Two-step equations"), id: "another" };
  const second = draft("Solve 4x + 8 = 20", 3);
  const bank = [
    draft("Solve 7x − 6 = 29", 5),
    { ...second, plan: { ...second.plan, atomIds: ["id2"] } },
  ];
  const files = new Map<string, unknown>();
  const atoms = right.atoms.map((a) => ({ ...a, id: "id2" }));
  await publishMath(
    { write: (key, value) => files.set(key, value), writeText: () => {}, log: () => {} },
    [left, { ...right, atoms }],
    [],
    bank,
  );
  const json = files.get("lesson.math.json") as { tracks: Track[] };
  expect(json.tracks).toHaveLength(1);
  expect(json.tracks[0]?.topicIds).toEqual(["lesson-name", "another"]);
  expect(json.tracks[0]?.problems.slice(0, 2).map((q) => q.bankId)).toEqual(["b1", "b2"]);
});

it("uses exact written and choice answers for complete mathematical stems", () => {
  const seed = draft("Solve 4(x+2) = 10", 0.5);
  expect(
    adapt({ ...seed, type: "written", rubric: [], modelAnswer: "x = 1/2" }, "b")?.problem.answer,
  ).toBe("1/2");
  const options = [{ id: "A", text: "1/2", sourceAtomId: null, whyWrong: null }];
  expect(adapt({ ...seed, type: "choice", key: "A", options }, "b")?.problem.answer).toBe("1/2");
  expect(
    adapt({ ...seed, type: "written", rubric: [], modelAnswer: "x = 1/2 meters" }, "b"),
  ).toBeNull();
});
