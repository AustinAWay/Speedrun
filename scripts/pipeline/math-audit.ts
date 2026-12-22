import assert from "node:assert/strict";
import {
  diagnose,
  type Problem,
  parseAnswer,
} from "../../src/pipeline/questions/math/diagnosis.ts";
import { generate, skillIds } from "../../src/pipeline/questions/math/generate.ts";
import { checkWork } from "../../src/pipeline/questions/math/work.ts";

function verify(p: Problem) {
  const algebra = p.ask === "Solve for x";
  const given = p.expression.replace(/(\d+)% of (\d+)/u, "($1/100)*$2");
  const final = algebra ? `x=${p.answer}` : p.answer;
  assert.equal(checkWork(p, `${given}\n${final}`).kind, "complete", given);
  assert.equal(diagnose(p, p.answer).kind, "correct");
  for (const step of p.steps) assert.equal(parseAnswer(step.value), step.value);
  for (const r of p.routes) {
    // Recompute the answer implied by the displayed line using the scratchpad's
    // expression parser, separate from the generator's handwritten formulas.
    const last = r.line.split(", so ").at(-1)?.split(" as ")[0];
    assert(last);
    const line = algebra ? last : last.split(" = ")[0];
    assert(line);
    const result = checkWork(p, line);
    assert.equal(result.kind, "wrong", `${given} → ${line}`);
    assert.equal(result.value, r.answer, `${given} → ${line}`);
    const found = diagnose(p, r.answer);
    assert.equal(found.kind, "check");
    assert(found.candidates.includes(r));
    assert(p.steps[r.step]);
  }
}

export function audit() {
  const codes = new Set<string>();
  const expressions = new Set<string>();
  let routes = 0;
  let ambiguous = 0;
  let answers = 0;
  for (const skill of skillIds) {
    for (const p of generate(skill, Infinity)) {
      assert(!expressions.has(p.expression));
      expressions.add(p.expression);
      verify(p);
      routes += p.routes.length;
      for (const r of p.routes) codes.add(r.code);
      for (const value of new Set(p.routes.map((r) => r.answer))) {
        answers++;
        if (p.routes.filter((r) => r.answer === value).length > 1) ambiguous++;
      }
    }
  }
  return {
    skills: skillIds.length,
    problems: expressions.size,
    errorTypes: codes.size,
    routes,
    wrongProblemAnswerPairs: answers,
    ambiguous,
  };
}

if (import.meta.main) console.log(audit());
