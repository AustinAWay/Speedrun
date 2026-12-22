import { category, changes, compile } from "./compiler.ts";
import { type Problem, parseAnswer, type Route } from "./diagnosis.ts";
import type { Feedback } from "./feedback.ts";

export interface Probe {
  expression: string;
  answer: string;
  predictions: Map<string, string>;
}

export function probeSources(problem: Problem, blocked: (text: string) => boolean) {
  const sources: string[] = [];
  for (const text of changes(problem.expression)) {
    if (!blocked(text)) sources.push(text);
    if (sources.length >= 16) break;
  }
  return sources;
}

// Predict every result of repeating any of the candidate errors. A probe is
// useful only when all the errors survive and their result sets are disjoint.
export function partition(q: Problem, codes: Set<string>): Probe | null {
  const found = new Set<string>();
  const predictions = new Map<string, string>();
  for (const { code, answer } of q.routes) {
    if (!codes.has(code)) continue;
    const owner = predictions.get(answer);
    if (owner && owner !== code) return null;
    predictions.set(answer, code);
    found.add(code);
  }
  if (found.size !== codes.size) return null;
  return { expression: q.expression, answer: q.answer, predictions };
}

function cost(test: Probe, original: string) {
  let score = test.predictions.size;
  for (const result of [test.answer, ...test.predictions.keys()]) {
    if (result === original) score += 3;
    if (result.includes("/")) score += 4;
    if (result.length > 4) score += 3;
    if (result.startsWith("-")) score++;
  }
  return score;
}

export function separate(p: Problem, items: Route[]) {
  const codes = new Set(items.map((r) => r.code));
  if (codes.size < 2) return null;
  let best: Probe | null = null;
  let least = Infinity;
  // Published courses supply an explicit list after checking reserved content.
  const choices = p.probeSources ?? probeSources(p, () => false);
  for (const source of choices) {
    try {
      const q = compile(source);
      if (category(q) !== category(p) || q.answer === p.answer) continue;
      const test = partition(q, codes);
      if (!test) continue;
      const score = cost(test, items[0]?.answer ?? "");
      if (score < least) {
        best = test;
        least = score;
      }
      if (least === codes.size) break;
    } catch {
      // A changed number can make the equation degenerate.
    }
  }
  return best;
}

export function narrow(info: Feedback, probe: Probe, input: string): Feedback | null {
  const answer = parseAnswer(input, probe.expression.includes("="));
  if (answer === null) return null;
  const code = probe.predictions.get(answer);
  const evidence = `On ${probe.expression}, you got ${answer}.`;
  if (!code)
    return {
      ...info,
      probed: true,
      evidence,
      title: answer === probe.answer ? "The quick check is correct" : "I still need a step",
      body: "That doesn’t identify the earlier mistake. Choose a line below or show your own work.",
    };
  const options = info.options?.filter((r) => r.code === code) ?? [];
  return {
    title: "Do these steps match your method?",
    body: "If you used the same method both times, this fits both answers. Check against your work.",
    probed: true,
    evidence,
    options,
  };
}
