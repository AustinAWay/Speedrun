import assert from "node:assert/strict";
import { category, compile } from "../../src/pipeline/questions/math/compiler.ts";
import type { Problem } from "../../src/pipeline/questions/math/diagnosis.ts";
import { generate, skillIds } from "../../src/pipeline/questions/math/generate.ts";
import { partition, probeSources } from "../../src/pipeline/questions/math/probe.ts";

// Exhaustive over the supplied practice pool, conditional on repeating the
// same modeled error. No inference here about how often students repeat it.
function* pool(p: Problem) {
  for (const text of probeSources(p, () => false)) {
    try {
      const q = compile(text);
      if (category(p) === category(q) && q.answer !== p.answer) yield q;
    } catch {
      // A sibling need not be a solvable problem.
    }
  }
}

function evaluate(p: Problem) {
  const ambiguous = [...new Set(p.routes.map((r) => r.answer))]
    .map((answer) => new Set(p.routes.filter((r) => r.answer === answer).map((r) => r.code)))
    .filter((codes) => codes.size > 1);
  const total = ambiguous.length;
  if (!total) return { total, split: 0 };
  for (const q of pool(p)) {
    check(q, ambiguous);
    if (!ambiguous.some((set) => set.size > 0)) break;
  }
  return { total, split: total - ambiguous.filter((set) => set.size > 0).length };
}

export function probeAudit() {
  let ambiguous = 0,
    separated = 0;
  for (const id of skillIds) {
    for (const p of generate(id, Infinity)) {
      const { total, split } = evaluate(p);
      ambiguous += total;
      separated += split;
    }
  }
  return { ambiguous, separated, unresolved: ambiguous - separated };
}
if (import.meta.main) console.log(probeAudit());

function check(q: Problem, ambiguous: Set<string>[]) {
  for (const codes of ambiguous) {
    if (!codes.size) continue;
    const t = partition(q, codes);
    if (!t) continue;
    for (const r of q.routes)
      if (codes.has(r.code)) assert.equal(t.predictions.get(r.answer), r.code);
    codes.clear();
  }
}
