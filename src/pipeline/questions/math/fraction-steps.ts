import type { Checkpoint } from "./diagnosis.ts";
import { change } from "./expression.ts";
import { type Expr, unwrap } from "./syntax.ts";

type Bin = Extract<Expr, { left: Expr }>;

function fraction(node: Expr) {
  const text = unwrap(node).text.replaceAll(/\s/gu, "");
  const parts = /^([+-]?\d+)\/(\d+)$/u.exec(text);
  return parts ? ([BigInt(parts[1] ?? ""), BigInt(parts[2] ?? "")] as const) : null;
}

function add(node: Bin, a: bigint, b: bigint, c: bigint, d: bigint) {
  let u = b,
    v = d;
  while (v) [u, v] = [v, u % v];
  const m = (b * d) / u;
  const left = (a * m) / b,
    right = (c * m) / d;
  const op = node.op === "+" ? "+" : "−";
  const combine = node.op === "+" ? "Add" : "Subtract";
  const steps: Checkpoint[] = [];
  if (b !== d)
    steps.push({
      prompt: "Find a common denominator.",
      value: String(m),
      why: `Use pieces of size 1/${m}. The smallest positive multiple shared by ${b} and ${d} is ${m}.`,
    });
  for (const [n, k] of [
    [a, b],
    [c, d],
  ] as const) {
    if (k === m) continue;
    steps.push({
      prompt: `Rewrite ${n}/${k} in units of 1/${m}.`,
      value: String((n * m) / k),
      why: `Multiply the top and bottom of ${n}/${k} by ${m / k}. That gives ${(n * m) / k}/${m}.`,
    });
  }
  const value = change(node.value);
  steps.push({
    prompt: "Combine the numerators.",
    value,
    why: `${combine} the counts and keep the denominator. (${left} ${op} ${right})/${m} = ${value}.`,
  });
  return steps;
}

export function fractionSteps(node: Expr): Checkpoint[] {
  if (!("left" in node)) return [];
  const l = fraction(node.left),
    r = fraction(node.right);
  if (!l || !r) return [];
  const [a, b] = l,
    [c, d] = r;
  if (node.op === "+" || node.op === "-") return add(node, a, b, c, d);
  const [u, v] = node.op === "/" ? [d, c] : [c, d];
  const steps: Checkpoint[] = [];
  if (node.op === "/")
    steps.push({
      prompt: "Find the reciprocal of the divisor.",
      value: change({ a: 0n, b: d, d: c }),
      why: `Keep ${a}/${b}. Replace division by ${c}/${d} with multiplication by ${d}/${c}.`,
    });
  const value = change(node.value);
  steps.push(
    {
      prompt: "Multiply the numerators.",
      value: String(a * u),
      why: `Multiply across the top. ${a} × ${u} = ${a * u}.`,
    },
    {
      prompt: "Multiply the denominators.",
      value: String(b * v),
      why: `Multiply across the bottom. ${b} × ${v} = ${b * v}.`,
    },
    {
      prompt: "Simplify the product.",
      value,
      why: `Put the results together. ${a * u}/${b * v} = ${value}.`,
    },
  );
  return steps;
}
