import assert from "node:assert/strict";
import { compile } from "../../src/pipeline/questions/math/compiler.ts";
import type { Problem } from "../../src/pipeline/questions/math/diagnosis.ts";
import { blank, submit } from "../../src/pipeline/questions/math/tutor.ts";
import { type Challenge, challenges } from "./math-challenges.ts";

function assess(p: Problem, lines: string[]) {
  const paper = blank();
  paper.draft = lines.join("\n");
  submit(p, paper);
  return paper;
}

function evaluate(sample: Challenge) {
  const { source, valid, correct, prefix, firstError, final, cause } = sample;
  const p = compile(source);
  assert.equal(p.answer, correct, source);
  const clean = assess(p, [...valid, correct]);
  const attempt = assess(p, [...prefix, firstError, final]);
  const only = assess(p, [final]);
  const options = only.issue?.options ?? [];
  return {
    acceptedClean: clean.done,
    firstError:
      attempt.issue?.location === prefix.length + 1 && attempt.draft.split("\n")[0] === firstError,
    namedRule: cause !== null && attempt.issue?.code === cause,
    modeled: cause !== null,
    compatible: cause !== null && options.some((q) => q.code === cause),
    ambiguous: options.length > 1,
    noMatch: !only.done && !options.length,
    misleadingSingle: cause === null && options.length === 1,
    lucky: only.done,
    unconfirmedClaims: !!only.issue?.code,
  };
}

export function benchmark(count: number, seed: number) {
  const scores = {
    cases: 0,
    acceptedClean: 0,
    firstError: 0,
    namedRule: 0,
    modeled: 0,
    compatible: 0,
    ambiguous: 0,
    noMatch: 0,
    misleadingSingle: 0,
    lucky: 0,
    unconfirmedClaims: 0,
  };
  for (const sample of challenges(count, seed)) {
    const result = evaluate(sample);
    scores.cases++;
    for (const key of Object.keys(result) as (keyof typeof result)[]) {
      scores[key] += Number(result[key]);
    }
  }
  return scores;
}

if (import.meta.main) {
  const n = Number(process.argv[2] ?? 11000),
    seed = Number(process.argv[3] ?? 731);
  assert(Number.isSafeInteger(n) && n > 0 && n <= 100000);
  assert(Number.isSafeInteger(seed));
  const scores = benchmark(n, seed);
  console.log(`Synthetic transcripts · seed ${seed}`, scores);
  assert.equal(scores.acceptedClean, n);
  assert.equal(scores.firstError, n);
  assert.equal(scores.unconfirmedClaims, 0);
}
