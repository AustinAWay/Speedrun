import { written } from "./algebra.ts";
import { calculationRoutes } from "./calculator.ts";
import { type Problem, parseAnswer, type Route } from "./diagnosis.ts";
import { equationRoutes } from "./equations.ts";
import { equation, substitute } from "./expression.ts";
import { signature } from "./syntax.ts";

export interface Feedback {
  title: string;
  body: string;
  evidence?: string;
  code?: string;
  options?: Route[];
  match?: Route;
  trial?: string;
  location?: number;
  corrected?: boolean;
  search?: number;
  probed?: boolean;
}

export function substituted(line: string, value: string) {
  const { left, right } = substitute(line, value);
  return `x = ${value} gives ${left} ≠ ${right}`;
}

export function activeRoutes(p: Problem, previous: string | undefined) {
  if (!previous || previous === p.expression) return p.routes;
  try {
    return p.ask === "Solve for x"
      ? equationRoutes(previous)
      : calculationRoutes(previous.split("=").at(-1) ?? previous);
  } catch {
    // The checked line may use notation the path search cannot rewrite.
    return [];
  }
}

// A written equation distinguishes many more paths than its root. Compare
// coefficients on *each* side before falling back to a value-only hypothesis.
export function observed(routes: Route[], line: string, algebra: boolean) {
  const key = signature(line);
  const exact = routes.filter((r) => !r.before?.length && signature(r.line) === key);
  if (exact.length === 1) return exact[0];
  if (!algebra || parseAnswer(line) !== null) return;
  const state = equation(line);
  if (state.isolated) return;
  const target = written(state);
  const similar = routes.filter((r) => !r.before?.length && written(equation(r.line)) === target);
  if (similar.length === 1) return similar[0];
}

function label(code: string) {
  switch (code) {
    case "stop":
      return "One division remains";
    case "partial-distribution":
    case "only-constant":
      return "Multiply both terms";
    case "same-sign":
      return "Check the sign";
    case "partial-division":
      return "Divide every term";
    case "lose-term":
    case "drop-constant":
      return "Balance the two sides";
    case "combine-both":
    case "unscaled-term":
    case "unscaled":
      return "Match the piece sizes";
    case "no-flip":
    case "flip-both":
    case "flip-first":
      return "Check the divisor";
    default:
      return "Check this step";
  }
}

export function confirmed(r: Route): Feedback {
  return { title: label(r.code), body: r.repair, code: r.code, match: r };
}

export function hypotheses(p: Problem, v: string, options: Route[], search: number): Feedback {
  const algebra = p.ask === "Solve for x";
  const evidence = algebra ? substituted(p.expression, v) : `Your answer was ${v}.`;
  return {
    title: options.length > 1 ? "Which step looks familiar?" : "Did you take this step?",
    evidence,
    ...(algebra ? { trial: v } : {}),
    search,
    body:
      options.length > 1
        ? `${options.length} possible paths lead to this answer. Choose yours for a hint.`
        : "Choose this step if it matches your work.",
    options,
  };
}
