import { compileCalculation } from "./calculator.ts";
import { type Problem, parseAnswer } from "./diagnosis.ts";
import { compileEquation } from "./equations.ts";
import { equation, notation } from "./expression.ts";
import type { Skill } from "./generate.ts";

function mathSource(raw: string) {
  const text = raw
    .trim()
    .replace(/^\$([^$]+)\$$/u, "$1")
    .replace(/^\\\((.+)\\\)$/u, "$1");
  if (text.length === 0 || text.length > 96)
    throw new Error("Enter a problem with 1 to 96 characters.");
  const normalized = notation(text);
  if ((normalized.match(/\d*\.?\d+/gu) ?? []).length > 18 || /\d{10}/u.test(text))
    throw new Error("Use at most 18 numbers, each with up to 9 digits.");
  if (/[\r\n]/u.test(normalized))
    throw new Error("Put the problem on one line. Add your steps below.");
  if (!/[0-9]/u.test(normalized)) throw new Error("Include numbers in your problem.");
  const display = normalized
    .replaceAll("-", "−")
    .replaceAll("*", "×")
    .replaceAll("%×", "% of ")
    .replaceAll("X", "x");
  if (display.length > 100) throw new Error("Use a shorter expression.");
  return display;
}

export function compile(raw: string): Problem {
  const source = mathSource(raw);
  if (!source.includes("=") && parseAnswer(source) !== null)
    throw new Error("Enter a calculation or an equation, such as 3(x − 2) = 12.");
  const problem = source.includes("=") ? compileEquation(source) : compileCalculation(source);
  if (problem.answer.length > 48 || problem.steps.some((step) => step.why.length > 240))
    throw new Error("Try smaller numbers so each step fits in the notebook.");
  return problem;
}

export function category(p: Problem): Skill {
  if (p.ask === "Solve for x") {
    const { left, right } = equation(p.expression);
    if (left.a && right.a) return "both";
    if (p.expression.includes("(")) return "distribute";
    return "linear";
  }
  if (p.expression.includes("%")) return "percent";
  const f = /^\d+\s*\/\s*\d+\s*([+×÷−])\s*\d+\s*\/\s*\d+$/u.exec(p.expression);
  switch (f?.[1]) {
    case "+":
      return "add";
    case "−":
      return "subtract";
    case "×":
      return "multiply";
    case "÷":
      return "divide";
    default:
      return "order";
  }
}

export function* changes(source: string) {
  const terms = Array.from(source.matchAll(/\d+(?:\.\d+)?/gu)).reverse();
  for (let i = 1; i <= 12; i++) {
    for (const term of terms) {
      const decimal = term[0].split(".")[1]?.length ?? 0;
      const old = Number(term[0]);
      const delta = ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) / 10 ** decimal;
      const revised = (old + delta).toFixed(decimal);
      if (Number(revised) <= 0) continue;
      yield source.slice(0, term.index) + revised + source.slice(term.index + term[0].length);
    }
  }
}

// Change a leaf, then solve and trace again. A structurally similar question
// can separate error hypotheses that collided on the original numbers.
export function variants(seed: Problem, count: number, exclude: (text: string) => boolean) {
  const selected: Problem[] = [];
  const values = new Set([seed.answer]);
  let attempts = 0;
  for (const text of changes(seed.expression)) {
    if (selected.length === count || attempts++ >= 48) break;
    if (exclude(text)) continue;
    try {
      const p = compile(text);
      if (!p.routes.length || values.has(p.answer) || category(p) !== category(seed)) continue;
      values.add(p.answer);
      selected.push(p);
    } catch {
      // A mutation can destroy uniqueness or introduce division by zero.
    }
  }
  return selected;
}
