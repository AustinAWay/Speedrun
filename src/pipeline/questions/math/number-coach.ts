import { reductions } from "./calculator.ts";
import { parseAnswer } from "./diagnosis.ts";
import { change, expression } from "./expression.ts";
import type { Feedback } from "./feedback.ts";
import { type Expr, readExpression, unwrap } from "./syntax.ts";

function last(raw: string) {
  return raw.split("=").at(-1)?.trim() ?? raw;
}
function value(node: Expr) {
  return change(node.value);
}
function fraction(node: Expr) {
  return value(node).includes("/");
}

function addition(node: Extract<Expr, { left: Expr }>, level: number) {
  const l = unwrap(node.left).text,
    r = unwrap(node.right).text;
  const leftDen = l.split("/")[1]?.trim(),
    rightDen = r.split("/")[1]?.trim();
  if (leftDen && leftDen === rightDen)
    return `Your denominators already match. ${node.op === "+" ? "Add" : "Subtract"} the two numerators and keep ${leftDen} underneath.`;
  if (level === 1)
    return `Rewrite ${l} and ${r} with the same denominator. Enter the whole expression with your new fractions.`;
  const d1 = expression(value(node.left)).d,
    d2 = expression(value(node.right)).d;
  return `Try ${d1 * d2} as the denominator. Multiply the top and bottom of ${value(node.left)} by ${d2}, and those of ${value(node.right)} by ${d1}.`;
}

export function numericalHint(from: string, level: number) {
  const line = last(from),
    tree = readExpression(line);
  const node = reductions(tree)[0];
  if (!node) return "Write this value as a single fraction, decimal or integer.";
  if (node.op === "percent")
    return `Rewrite ${node.text} as a fraction over 100. Keep the multiplication by the whole.`;
  if ("left" in node && (fraction(node.left) || fraction(node.right))) {
    if (node.op === "+" || node.op === "-") return addition(node, level);
    if (node.op === "/")
      return `Keep ${value(node.left)} and multiply by the reciprocal of ${value(node.right)}. Enter that multiplication.`;
    return "Multiply the numerators together and the denominators together. Enter their product as one fraction.";
  }
  if (node !== tree)
    return level === 1
      ? `Start with ${node.text}. Leave the rest of the expression in place.`
      : `Replace ${node.text} with ${value(node)}. Keep the signs on all the other terms.`;
  return `Work out ${node.text}. Check the sign between the numbers.`;
}

function compare(a: Expr, b: Expr): Feedback | null {
  const p = unwrap(a),
    q = unwrap(b);
  if (value(p) === value(q)) return null;
  if ("left" in p && "left" in q && p.op === q.op) {
    if (p.op === "/" && p.left.text === q.left.text)
      return {
        title: "The piece size changed",
        evidence: `${p.text} ≠ ${q.text}`,
        body: "Scale the numerator and denominator by the same factor to keep the value.",
      };
    if (value(p.left) === value(q.left)) return compare(p.right, q.right);
    if (value(p.right) === value(q.right)) return compare(p.left, q.left);
  }
  return {
    title: "This part changed value",
    evidence: `${p.text} ≠ ${q.text}`,
    body: `Recheck ${p.text} on its own, then put it back in the expression.`,
  };
}

export function numericalSlip(
  from: string,
  input: string,
  v: string | null,
  reason: string,
): Feedback {
  const previous = last(from);
  try {
    const step = input.split("=").find((t) => t.trim() && change(expression(t)) === v) ?? input;
    const prior = readExpression(previous);
    if (parseAnswer(step) === null) {
      const diff = compare(prior, readExpression(step));
      if (diff) return diff;
    }
    const node = unwrap(prior);
    if (
      v !== null &&
      "left" in node &&
      node.op === "+" &&
      node.right.value.b * node.right.value.d > 0n
    ) {
      const answer = expression(v),
        first = expression(value(node.left));
      if (answer.b * first.d <= first.b * answer.d)
        return {
          title: "Check the size of your answer",
          body: `Adding the positive number ${value(node.right)} should give more than ${value(node.left)}. You entered ${v}.`,
        };
    }
    return {
      title: "Check the calculation",
      body: numericalHint(from, 1),
      evidence: `Your line gives ${v}.`,
    };
  } catch {
    return { title: "This line changed value", body: reason };
  }
}
