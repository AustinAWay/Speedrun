import { change, type Equation, equation } from "./expression.ts";
import { plus, scalar, times } from "./linear.ts";

// If L-R = ax+b and L'-R' = cx+d, the only possible nonzero scale
// between them is c/a. After applying it, the two residual expressions
// must be identical. This covers skipped and reordered steps as well.
export function transformation(from: Equation, to: Equation) {
  const before = plus(from.left, from.right, -1n);
  const after = plus(to.left, to.right, -1n);
  if (!before.a || !after.a) return null;
  const k = scalar(after.a * before.d, before.a * after.d);
  const l = plus(to.left, times(from.left, k), -1n);
  const r = plus(to.right, times(from.right, k), -1n);
  const difference = plus(l, r, -1n);
  return { scale: change(k), left: change(l), right: change(r), gap: change(difference) };
}

function shift(text: string) {
  if (/^[-−]/u.test(text) && !text.includes(" ")) return `subtract ${text.slice(1)}`;
  return `add ${text.includes(" ") ? `(${text})` : text}`;
}

function scaleBy(scale: string) {
  if (/^1\/\d+$/u.test(scale)) return `divide by ${scale.slice(2)}`;
  return `multiply by ${scale}`;
}

export function equivalentMove(previous: string, current: string) {
  const from = equation(previous),
    to = equation(current);
  const step = transformation(from, to);
  if (step?.gap !== "0") return "";
  if (change(from.left) === change(to.right) && change(from.right) === change(to.left))
    return "Swap the sides";
  const operations = [];
  if (step.scale !== "1") operations.push(scaleBy(step.scale));
  if (step.left !== "0") operations.push(shift(step.left));
  if (!operations.length) return "Same value on each side as before";
  return `On both sides, ${operations.join(", then ")}`;
}

export function imbalance(from: Equation, to: Equation) {
  const step = transformation(from, to);
  if (!step) return "The x terms cancel here. This line no longer singles out one value of x.";
  if (step.scale === "1") {
    return `The left side changed by ${step.left} and the right by ${step.right}. Apply the same change on each side.`;
  }
  if (step.left === "0")
    return `The left side was scaled by ${step.scale}. Multiply the right side by that same factor.`;
  return `After scaling each side by ${step.scale}, the extra change on the left is ${step.left} and on the right it is ${step.right}.`;
}
