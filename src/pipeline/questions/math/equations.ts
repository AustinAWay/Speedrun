import { finish, paths, written } from "./algebra.ts";
import type { Problem, Route } from "./diagnosis.ts";
import { expansions } from "./expansion.ts";
import { equation, substitute } from "./expression.ts";
import { notation } from "./linear.ts";
import { signed } from "./problem.ts";

function same(a: string, b: string) {
  const clean = (t: string) => notation(t).replaceAll(/\s/gu, "").toLowerCase();
  return clean(a) === clean(b);
}

// Each route is a witness. Its prefix preserves the root, its next move
// changes the root, and the resulting equation has a single exact solution.
export function equationRoutes(source: string) {
  const state = equation(source);
  const canonical = written(state);
  const prefix = same(source.replace(/(?<![\d.])1x/gu, "x"), canonical) ? [] : [canonical];
  const unique = new Map<string, Route>();
  const add = (r: Route) => {
    if (
      r.answer === state.solution ||
      r.line.length > 100 ||
      r.before?.some((line) => line.length > 100)
    )
      return;
    unique.set(JSON.stringify([r.code, r.before, r.line]), r);
  };
  if (/[()]/u.test(notation(source))) for (const r of expansions(source)) add(r);
  for (const r of paths(state, prefix)) add(r);
  return [...unique.values()];
}

export function compileEquation(expression: string): Problem {
  const { solution, steps } = finish(expression);
  const { left } = substitute(expression, solution);
  return {
    ask: "Solve for x",
    expression,
    answer: solution,
    steps: steps.map((s) => ({ ...s, why: `${s.why} ${s.line}.` })),
    alternative: `Check the original equation. When x = ${solution}, both sides equal ${left}.`,
    routes: equationRoutes(expression),
  };
}

export function linear(a: number, b: number, x: number) {
  return compileEquation(`${a}x ${signed(b)} = ${a * x + b}`);
}
export function distribute(a: number, b: number, x: number) {
  return compileEquation(`${a}(x ${signed(b)}) = ${a * (x + b)}`);
}
export function bothSides(a: number, b: number, x: number, k: number) {
  return compileEquation(`${a + k}x ${signed(b)} = ${k}x ${signed(a * x + b)}`);
}
