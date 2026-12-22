import { expect, it } from "vitest";
import { replay } from "../../../../scripts/pipeline/math-audit.ts";
import { benchmark } from "../../../../scripts/pipeline/math-benchmark.ts";
import { compile } from "./compiler.ts";
import type { Problem } from "./diagnosis.ts";
import { equation } from "./expression.ts";
import { advance, current, practiceSet, skip, start } from "./practice.ts";
import { narrow, separate } from "./probe.ts";
import { equivalentMove, transformation } from "./proof.ts";
import { restore } from "./restore.ts";
import { blank, choose, repair, revise, submit } from "./tutor.ts";
import { checkWork } from "./work.ts";

function attempt(p: Problem, entry: string) {
  const paper = blank();
  paper.draft = entry;
  submit(p, paper);
  return paper;
}
const sample = compile("3(x − 2) + 5 = 2x + 9");
const first = compile("2x + 4 = 12");

it("traces a wrong answer on a previously unseen equation and repairs a single term", () => {
  const sheet = attempt(sample, "6");
  expect(sheet.issue?.code).toBeUndefined();
  expect(sheet.issue?.options).toMatchObject([{ code: "partial-distribution", answer: "6" }]);
  choose(sample, sheet, 0);
  expect(sheet.issue?.match?.focus?.value).toBe("-6");
  expect(repair(sample, sheet, "6")).toBe(false);
  expect(repair(sample, sheet, "-6")).toBe(true);
  expect(sheet.lines).toEqual(["(3x − 6) + 5 = 2x + 9"]);
  sheet.draft = "3x-1=2x+9\nx-1=9\n10";
  submit(sample, sheet);
  expect(sheet).toMatchObject({ done: true, assisted: true, revealed: false });
});

it("respects arbitrary legal transformations outside the path graph", () => {
  for (const path of [
    "12=4x−28\nx=10",
    "(x-5)/2=5/2\n10=x",
    "3(10−x)=0\n10",
    "0.125x=1.25\nx=10",
  ]) {
    expect(attempt(sample, path)).toMatchObject({ done: true, assisted: false });
  }
  const wrong = attempt(first, "x+2=6\nx=8\nx=4");
  expect(wrong.issue).toMatchObject({ code: "same-sign", location: 2 });
  expect(wrong.lines).toEqual(["x+2=6"]);
  expect(wrong.draft).toBe("x=8\nx=4");
  expect(attempt(first, "2x=8\n8").issue?.code).toBe("stop");
  expect(attempt(first, "2x=8\n2x=8\n8").issue?.location).toBe(3);
  revise(wrong, 0);
  expect(wrong.draft).toBe("x+2=6\nx=8\nx=4");
  expect(wrong.lines).toEqual([]);
});

it("synthesizes a follow-up only if it splits every surviving cause", () => {
  const issue = attempt(first, "8").issue;
  if (!issue?.options) throw new Error("Missing competing explanations");
  expect(issue.options).toHaveLength(3);
  const probe = separate(first, issue.options);
  if (!probe) throw new Error("Expected a discriminating follow-up");
  expect(probe.expression).toBe("2x + 4 = 14");
  expect(narrow(issue, probe, "10")?.options?.map((q) => q.code)).toEqual(["stop"]);
  expect(narrow(issue, probe, "x=9")?.options?.map((q) => q.code)).toEqual([
    "same-sign",
    "same-sign",
  ]);
  expect(narrow(issue, probe, "5")?.options).toHaveLength(3);
  expect(narrow(issue, probe, "10")?.code).toBeUndefined();
  expect(narrow(issue, probe, "") === null).toBe(true);
  expect(separate({ ...first, probeSources: [] }, issue.options)).toBeNull();
  const division = compile("1/2 ÷ 1/3");
  const errors = division.routes.filter((q) => q.answer === "1/6");
  expect(errors.length).toBeGreaterThan(1);
  expect(separate(division, errors)).toBeNull();
});

it("detects written fraction errors inside a larger calculation, preserving unreduced operands", () => {
  const p = compile("5 * (6/9 + 7/13) - 14");
  expect(attempt(p, "5 * ((6+7)/(9+13)) - 14").issue?.code).toBe("combine-both");
  expect(attempt(p, "-243/22").issue?.options).toContainEqual(
    expect.objectContaining({ code: "combine-both" }),
  );
  const frac = compile("1/2 + 1/3");
  expect(attempt(frac, "3/6 + 1/6").issue?.code).toBe("unscaled-term");
  expect(attempt(frac, "3/6 + 2/6\n10/12").done).toBe(true);
  expect(attempt(compile("25% of 80"), "1/4 × 80\n20").done).toBe(true);
  expect(attempt(compile("1/2 ÷ 1/3"), "1/2 * (3/1)\n1 1/2").done).toBe(true);
});

it("handles sign, zero, fractional and right-hand unknowns without inventing solutions", () => {
  const cases = [
    ["3x−(2x+1)=-4(x-3)", "13/5"],
    ["-(x+2)=1/3", "-7/3"],
    ["1/2 + 1/3 = x/6", "5"],
    ["x+3=3", "0"],
    ["0.4(0.2x + 7.8) = 1.56", "-39/2"],
    ["(3/5 + 2/3) ÷ (4/7 − 1/5)", "133/39"],
    ["\\frac{2x+4}{3} = 6", "7"],
    ["7.5% of 40", "3"],
  ] as const;
  for (const [source, key] of cases) {
    const p = compile(source);
    expect(p.answer).toBe(key);
    expect(checkWork(p, key).kind).toBe("complete");
    for (const r of p.routes) replay(p, r);
  }
  for (const value of [
    "x*x=9",
    "x/(x+1)=3",
    "2x=2x+2",
    "x+1=x+1",
    "window.foo()",
    "1/0+2",
    "1".repeat(97),
  ])
    expect(() => compile(value)).toThrow();
});

it("makes no unsupported assertion for an unknown answer or invalid syntax", () => {
  const unmatched = attempt(first, "888");
  expect(unmatched.issue?.options).toBeUndefined();
  expect(unmatched.code).toBe("");
  expect(unmatched.issue?.evidence).toContain("1780 ≠ 12");
  const bad = attempt(first, "2x=8\nx=(4");
  expect(bad.issue?.title).toBe("Check the notation");
  expect(bad.lines).toEqual(["2x=8"]);
  expect(bad.assisted).toBe(false);
  expect(attempt(first, "x=x").issue?.title).toBe("The x terms cancel");
});

it("retains work, diagnosis and assisted status across skipping and restoration", () => {
  const track = practiceSet(first.expression),
    book = start([track]);
  const { record } = current(book, [track]);
  record.paper = attempt(first, "2x=8\nx=8");
  const saved = structuredClone(record.paper);
  skip(record);
  const revived = restore([track], JSON.stringify(book), false);
  const r = current(revived, [track]).record;
  for (let i = 1; i < track.problems.length; i++) skip(r);
  expect(r.paper).toEqual(saved);
  r.paper.draft = "4";
  submit(first, r.paper);
  advance(r, track);
  expect(r.results).toEqual(["guided"]);
  expect(restore([track], "bad data", false)).toEqual(start([track]));
  record.paper.lines = ["x=2"];
  expect(restore([track], JSON.stringify(book), false)).toEqual(start([track]));
});

it("checks first-error localization on independently constructed student scripts", () => {
  const scores = benchmark(99, 9721);
  expect(scores).toMatchObject({
    acceptedClean: 99,
    firstError: 99,
    lucky: 9,
    unconfirmedClaims: 0,
  });
  expect(scores.namedRule).toBeGreaterThan(70);
});

it("proves the exact operation between two equivalent lines and measures any imbalance", () => {
  expect(equivalentMove("2x+4=12", "x+2=6")).toContain("divide by 2");
  expect(equivalentMove("2x+4=12", "2x=8")).toContain("subtract 4");
  expect(equivalentMove("x+2=6", "6=x+2")).toContain("Swap");
  const from = equation("2x+4=12");
  expect(transformation(from, equation("x + 7 = 11"))).toEqual({
    scale: "1/2",
    left: "5",
    right: "5",
    gap: "0",
  });
  expect(transformation(from, equation("x + 7 = 10"))).toMatchObject({ scale: "1/2", gap: "1" });
  expect(transformation(from, equation("x=x"))).toBeNull();
});
