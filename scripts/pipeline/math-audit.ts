import assert from "node:assert/strict";
import {
  type Problem,
  parseAnswer,
  type Route,
} from "../../src/pipeline/questions/math/diagnosis.ts";
import { generate, skillIds } from "../../src/pipeline/questions/math/generate.ts";
import { checkWork } from "../../src/pipeline/questions/math/work.ts";

export function replay(p: Problem, r: Route) {
  const work = [...(r.before ?? []), r.line];
  const result = checkWork(p, work.join("\n"));
  const path = `${p.expression} → ${work.join(" → ")}`;
  assert.equal(result.kind, "wrong", path);
  assert.equal(result.line, work.length, path);
  assert.equal(result.value, r.answer, path);
  assert.equal(r.step, work.length - 1, path);
  assert.notEqual(r.answer, p.answer, path);
  assert(r.correction, path);
  const fix = checkWork(p, r.correction);
  assert(fix.kind === "complete" || fix.kind === "continue", `${path} repair: ${r.correction}`);
  if (r.focus) assert.equal(parseAnswer(r.focus.value), r.focus.value, path);
}

function verify(p: Problem) {
  const final = p.ask === "Solve for x" ? `x=${p.answer}` : p.answer;
  assert.equal(checkWork(p, `${p.expression}\n${final}`).kind, "complete", p.expression);
  for (const s of p.steps) assert.equal(parseAnswer(s.value), s.value);
  for (const r of p.routes) replay(p, r);
}

export function audit() {
  const codes = new Set<string>(),
    expressions = new Set<string>();
  let routes = 0,
    ambiguous = 0,
    answers = 0,
    differentCauses = 0;
  for (const skill of skillIds) {
    for (const p of generate(skill, Infinity)) {
      assert(!expressions.has(p.expression));
      expressions.add(p.expression);
      verify(p);
      routes += p.routes.length;
      for (const r of p.routes) codes.add(r.code);
      const counts = collisions(p);
      answers += counts.answers;
      ambiguous += counts.ambiguous;
      differentCauses += counts.differentCauses;
    }
  }
  return {
    skills: skillIds.length,
    problems: expressions.size,
    errorTypes: codes.size,
    routes,
    wrongProblemAnswerPairs: answers,
    ambiguous,
    differentCauses,
  };
}

if (import.meta.main) console.log(audit());

function collisions(p: Problem) {
  const values = new Set(p.routes.map((r) => r.answer));
  let ambiguous = 0,
    differentCauses = 0;
  for (const value of values) {
    const candidates = p.routes.filter((r) => r.answer === value);
    if (candidates.length > 1) ambiguous++;
    if (new Set(candidates.map((r) => r.code)).size > 1) differentCauses++;
  }
  return { answers: values.size, ambiguous, differentCauses };
}
