import { expect, it } from "vitest";
import { audit } from "../../../../scripts/pipeline/math-audit.ts";
import { diagnose, parseAnswer, ratio } from "./diagnosis.ts";
import { bothSides, distribute, linear } from "./equations.ts";
import { product, sum } from "./fractions.ts";
import { demoTracks, generate } from "./generate.ts";
import { checkWork } from "./work.ts";

const p = linear(2, 4, 4);
it("distinguishes invalid, correct, unmatched, unique and ambiguous responses", () => {
  expect(diagnose(p, "x=12 / 3")).toEqual({ kind: "correct" });
  expect(diagnose(p, "8/0").kind).toBe("invalid");
  expect(diagnose(p, "701").kind).toBe("unknown");
  expect(diagnose(p, "6")).toMatchObject({
    kind: "check",
    candidates: [
      { code: "drop-constant" },
      { code: "subtract-factor" },
      { code: "drop-constant", before: ["x + 2 = 6"] },
    ],
  });
  expect(diagnose(p, "16/2")).toMatchObject({
    kind: "check",
    candidates: [
      { code: "same-sign", step: 0 },
      { code: "stop", step: 1, before: ["2x = 8"] },
      { code: "same-sign", step: 1, before: ["x + 2 = 6"] },
    ],
  });
  expect(diagnose(sum(1, 2, 1, 3, false), "0.4")).toMatchObject({
    candidates: [{ code: "combine-both" }],
  });
  expect(diagnose(sum(1, 2, 1, 3, false), "10/12").kind).toBe("correct");
});

it("keeps exact rational answers and rejects untrusted input", () => {
  for (const v of ["−3 / 2", "-1 1/2", "-1.500", "3/-2"]) expect(parseAnswer(v)).toBe("-3/2");
  expect(parseAnswer("+.50")).toBe("1/2");
  expect(parseAnswer("0.333333333333333333")).not.toBe("1/3");
  expect(parseAnswer("9007199254740993")).toBe("9007199254740993");
  for (const v of [
    "",
    "NaN",
    "1 3/2",
    "1e90",
    "4/0",
    "1/2/3",
    "x=4",
    "2+2",
    "1".repeat(81),
    "<img>",
  ])
    expect(parseAnswer(v)).toBeNull();
  expect(() => ratio(1, 0)).toThrow();
});

it("credits different legal equation paths and flags the first changed solution even after a lucky answer", () => {
  for (const work of ["2x=8\nx=4", "x+2=6\n4=x", "2(x+2)=12\n-3x=-12\nx=4", "0.5x+1=3\n x=4"])
    expect(checkWork(p, work).kind).toBe("complete");
  expect(checkWork(p, "2x=8")).toEqual({ kind: "continue" });
  expect(checkWork(p, "2x=8\nx=8\nx=4")).toMatchObject({
    kind: "wrong",
    line: 2,
    reason: expect.stringContaining("1/2"),
  });
  expect(checkWork(p, "2x=16")).toMatchObject({
    kind: "wrong",
    line: 1,
    reason: expect.stringContaining("left side changed by -4"),
  });
  expect(checkWork(p, "2x=8\n\n2x=2x")).toMatchObject({ kind: "wrong", line: 3 });
  expect(checkWork(distribute(2, 4, 4), "x+4=8\nx=4").kind).toBe("complete");
  expect(checkWork(bothSides(2, 4, 4, 2), "4x=2x+8\n2x=8\nx=4").kind).toBe("complete");
});
it("separates unreadable lines from mathematical errors", () => {
  for (const line of [
    "x=4/0",
    "x*x=16",
    "x=2/2x",
    "x=(4",
    "x=4a",
    "x=4=4",
    "x=2+",
    "x=alert(4)",
    `x=${"1".repeat(100)}`,
    "x=4\n".repeat(16),
  ])
    expect(checkWork(p, line).kind).toBe("invalid");
  expect(checkWork(sum(1, 2, 1, 3, false), "3/6 + 2/6\n 4/6")).toMatchObject({
    kind: "wrong",
    line: 2,
    value: "2/3",
  });
  expect(checkWork(product(1, 2, 1, 3, true), "1/2 ÷ 1/3\n1/2 × 3/1\n1.5").kind).toBe("complete");
});

it("recomputes every displayed route and every generated problem", { timeout: 60_000 }, () => {
  expect(audit()).toMatchObject({
    skills: 9,
    problems: 2966,
    errorTypes: 38,
    routes: 66262,
    wrongProblemAnswerPairs: 33427,
    ambiguous: 12162,
    differentCauses: 5065,
  });
  expect(demoTracks().every((t) => t.problems.length === 12)).toBe(true);
  expect(generate("linear", 2, () => true)).toEqual([]);
});
