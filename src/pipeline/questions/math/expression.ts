import { parseAnswer, reduce } from "./diagnosis.ts";
import { type Linear, notation, plus, rational } from "./linear.ts";
import { readExpression } from "./syntax.ts";

export { type Linear, notation, plus } from "./linear.ts";

export interface Equation {
  left: Linear;
  right: Linear;
  solution: string | null;
  isolated: boolean;
}

export function root(left: Linear, right: Linear) {
  const diff = plus(left, right, -1n);
  return diff.a ? reduce(-diff.b, diff.a) : null;
}

export function equation(text: string): Equation {
  const pieces = notation(text).split("=");
  if (pieces.length !== 2) throw new Error("Write one equation per line, using the equals sign.");
  const left = expression(pieces[0] ?? "");
  const right = expression(pieces[1] ?? "");
  const isolated = pieces.some((t) => t.trim().toLowerCase() === "x") && (!left.a || !right.a);
  return { left, right, solution: root(left, right), isolated };
}

export function change(l: Linear) {
  if (!l.a) return reduce(l.b, l.d);
  const coeff = reduce(l.a, l.d);
  const k = coeff.includes("/") ? `(${coeff})` : coeff;
  const term = coeff === "1" ? "x" : coeff === "-1" ? "−x" : `${k}x`;
  if (!l.b) return term;
  const b = reduce(l.b, l.d);
  return `${term} ${b.startsWith("-") ? "−" : "+"} ${b.replace("-", "")}`;
}

export function expression(text: string): Linear {
  const value = parseAnswer(text);
  return value === null ? readExpression(text).value : rational(value);
}

export function substitute(text: string, value: string) {
  const { left, right } = equation(text);
  const x = expression(value);
  if (x.a) throw new Error("Choose a number to substitute for x.");
  const at = (q: Linear) => reduce(q.a * x.b + q.b * x.d, q.d * x.d);
  return { left: at(left), right: at(right) };
}

export function approximate(value: string) {
  const [n, d] = value.split("/");
  return Number(n) / Number(d ?? 1);
}
