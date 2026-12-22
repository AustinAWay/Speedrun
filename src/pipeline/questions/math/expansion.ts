import type { Route } from "./diagnosis.ts";
import { change, equation } from "./expression.ts";
import { inverse, notation, scalar, times } from "./linear.ts";
import { type Expr, readExpression, replace, unwrap, walk } from "./syntax.ts";

function product(e: Expr) {
  if (e.op === "-" && e.right.op === "group") return { factor: scalar(-1n), sum: unwrap(e.right) };
  if (e.op === "negative") return { factor: scalar(-1n), sum: unwrap(e.child) };
  if (e.op !== "*" && e.op !== "/") return null;
  if (!e.right.value.a) {
    const factor = e.op === "/" ? inverse(e.right.value) : e.right.value;
    return { factor, sum: unwrap(e.left) };
  }
  if (e.op === "*" && !e.left.value.a) return { factor: e.left.value, sum: unwrap(e.right) };
  return null;
}

function mistakes(node: Expr) {
  const p = product(node);
  if (!p) return [];
  const { sum, factor } = p;
  if (sum.op !== "+" && sum.op !== "-") return [];
  const sign = sum.op === "+" ? 1n : -1n;
  const a = sum.left.value,
    b = times(sum.right.value, scalar(sign));
  const pieces = [];
  for (const [first, second] of [
    [a, b],
    [b, a],
  ] as const) {
    const keep = change(times(first, factor)),
      missing = change(second);
    const k = change(factor),
      correct = change(times(second, factor));
    const op = missing.startsWith("-") || missing.startsWith("−") ? "−" : "+";
    const extra = missing.replace(/^[-−]/u, "");
    const error = `(${keep} ${op} ${extra})`;
    const prompt = `What is ${k} × (${missing})?`;
    const focus = second.a ? {} : { focus: { prompt, value: correct } };
    pieces.push({
      error,
      code: second.a ? "only-constant" : "partial-distribution",
      repair: `In ${node.text}, the factor ${k} applies to both terms. Multiply ${missing} by ${k} too.`,
      ...focus,
    });
    if (!second.a && factor.b !== -factor.d) {
      const neg = change(times(times(second, factor), scalar(-1n)));
      pieces.push({
        error: `(${keep} + (${neg}))`,
        code: "distribution-sign",
        repair: `Check the sign of ${k} × (${missing}). Equal signs give a positive product and opposite signs give a negative one.`,
        ...focus,
      });
    }
  }
  return pieces;
}

function* expansionRoutes(source: Expr, other: string, left: boolean): Generator<Route> {
  for (const node of walk(source)) {
    for (const { error, ...detail } of mistakes(node)) {
      const assemble = (piece: string) => {
        const side =
          node.op === "-"
            ? replace(source, node, `(${node.left.text} + ${piece})`)
            : replace(source, node, piece);
        return left ? `${side} = ${other}` : `${other} = ${side}`;
      };
      const line = assemble(error);
      if (line.length > 100) continue;
      const answer = equation(line).solution;
      if (!answer) continue;
      yield {
        ...detail,
        line,
        answer,
        step: 0,
        before: [],
        correction: assemble(
          `(${change(node.op === "-" ? times(node.right.value, scalar(-1n)) : node.value)})`,
        ),
      };
    }
  }
}

export function* expansions(text: string) {
  const [left, right] = notation(text).split("=");
  if (!left || !right) return;
  yield* expansionRoutes(readExpression(left), right.trim(), true);
  yield* expansionRoutes(readExpression(right), left.trim(), false);
}
