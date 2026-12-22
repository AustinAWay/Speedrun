import { type Route, ratio } from "./diagnosis.ts";
import { change } from "./expression.ts";
import { type Expr, unwrap } from "./syntax.ts";

type Binary = Extract<Expr, { left: Expr }>;
export interface Replacement {
  code: string;
  text: string;
  repair: string;
  focus?: NonNullable<Route["focus"]>;
}

const sign = (op: string) => (op === "-" ? "−" : op === "*" ? "×" : op === "/" ? "÷" : "+");
function parts(e: Expr) {
  const raw = unwrap(e).text.replaceAll(/\s/gu, "");
  const source = /^[+-]?\d+\/[1-9]\d*$/u.test(raw) ? raw : change(e.value);
  const [a, b] = source.split("/").map(Number);
  return [a ?? 0, b ?? 1] as const;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

function* add(a: number, b: number, c: number, d: number, op: string): Generator<Replacement> {
  const m = (b * d) / gcd(b, d);
  const left = (a * m) / b,
    right = (c * m) / d;
  const s = sign(op);
  const focus = {
    prompt: `What is the smallest positive multiple of both ${b} and ${d}?`,
    value: String(m),
  };
  const repair = `The denominator measures piece size. Rewrite both fractions in pieces of size 1/${m} before you combine them.`;
  if (op === "+" || b !== d)
    yield { code: "combine-both", text: `(${a} ${s} ${c})/(${b} ${s} ${d})`, repair, focus };
  if (b !== d) {
    yield { code: "keep-left", text: `(${a} ${s} ${c})/${b}`, repair, focus };
    yield { code: "keep-right", text: `(${a} ${s} ${c})/${d}`, repair, focus };
    yield {
      code: "unscaled",
      text: `${a}/${m} ${s} ${c}/${m}`,
      repair: `Changing the denominator to ${m} changes the piece size. Scale the numerators by the same factors.`,
      focus,
    };
  }
  for (const [n, k, v, w] of [
    [a, b, a, right],
    [c, d, left, c],
  ] as const) {
    if (m === k) continue;
    yield {
      code: "unscaled-term",
      text: `${v}/${m} ${s} ${w}/${m}`,
      repair: `In ${n}/${k}, multiplying the denominator by ${m / k} also requires multiplying ${n} by ${m / k}.`,
      focus: {
        prompt: `When ${n}/${k} has denominator ${m}, what is its numerator?`,
        value: String((n * m) / k),
      },
    };
  }
  yield {
    code: "combine-denominators",
    text: `(${left} ${s} ${right})/(${m} + ${m})`,
    repair: `Both fractions already use pieces of size 1/${m}. Keep the denominator ${m}.`,
  };
}

function* multiply(
  a: number,
  b: number,
  c: number,
  d: number,
  division: boolean,
): Generator<Replacement> {
  if (!a || !c) return;
  const u = division ? d : c,
    v = division ? c : d;
  const focus = { prompt: `What is the reciprocal of ${c}/${d}?`, value: ratio(d, c) };
  const repair = `Keep the first fraction. Multiply it by the reciprocal of ${c}/${d}.`;
  if (division) {
    yield { code: "no-flip", text: `${a}/${b} × ${c}/${d}`, repair, focus };
    yield { code: "flip-first", text: `${b}/${a} × ${c}/${d}`, repair, focus };
    yield { code: "flip-both", text: `${b}/${a} × ${d}/${c}`, repair, focus };
  } else
    yield {
      code: "flip-second",
      text: `${a}/${b} × ${d}/${c}`,
      repair: "The operation is multiplication. Keep both factors as written.",
    };
  const top = `(${a} × ${u})`,
    bottom = `(${b} × ${v})`;
  yield {
    code: "add-tops",
    text: `(${a} + ${u})/${bottom}`,
    repair: "Multiply the numerators together.",
    focus: { prompt: `What is ${a} × ${u}?`, value: String(a * u) },
  };
  yield {
    code: "add-bottoms",
    text: `${top}/(${b} + ${v})`,
    repair: "Multiply the denominators together.",
    focus: { prompt: `What is ${b} × ${v}?`, value: String(b * v) },
  };
  yield {
    code: "drop-bottom",
    text: top,
    repair: "That gives the numerator. Use the product of the denominators underneath it.",
  };
}

function* precedence(node: Binary): Generator<Replacement> {
  const l = node.left,
    r = node.right;
  if (node.op !== "+" && node.op !== "-") return;
  const s = sign(node.op);
  if (r.op === "*" || r.op === "/") {
    yield {
      code: "left-first",
      text: `(${l.text} ${s} ${r.left.text}) ${sign(r.op)} ${r.right.text}`,
      repair: `Work out ${r.text} before applying the ${s} sign. Parentheses around ${l.text} ${s} ${r.left.text} would change the order.`,
    };
  }
  const middle = l.op === "+" || l.op === "-" ? l.right : l;
  if (middle.op === "*" || middle.op === "/") {
    const tail = `(${middle.right.text} ${s} ${r.text})`;
    const prefix = l.text.slice(0, middle.right.start - l.start);
    yield {
      code: "right-first",
      text: prefix + tail,
      repair: `Work out ${middle.text} first. The last ${s} falls outside that operation.`,
    };
  }
}

function* rates(node: Expr): Generator<Replacement> {
  if (node.op !== "percent") return;
  const n = node.child.text,
    focus = { prompt: `What decimal equals ${n}%?`, value: change(node.value) };
  const repair = `Percent means per hundred. Convert ${n}% to ${n}/100 first.`;
  yield { code: "whole-rate", text: n, repair, focus };
  yield { code: "tenths", text: `${n}/10`, repair, focus };
}

function* percentOf(node: Binary): Generator<Replacement> {
  if (node.op !== "*" || node.left.op !== "percent") return;
  const whole = change(node.right.value),
    rate = change(node.left.value);
  yield {
    code: "rate-only",
    text: rate,
    repair: `That gives the rate. Multiply by ${whole} to find the share.`,
  };
  if (rate !== "0")
    yield {
      code: "divide-rate",
      text: `${whole} ÷ (${rate})`,
      repair: "The whole is given. Multiply it by the rate.",
    };
  for (const op of ["+", "−"])
    yield {
      code: op === "+" ? "increase" : "remainder",
      text: `${whole} ${op} (${node.text})`,
      repair: "The question asks for the share alone. Leave out the original whole.",
    };
}

function* fractions(node: Binary): Generator<Replacement> {
  const [a, b] = parts(node.left),
    [c, d] = parts(node.right);
  if ((b === 1 && d === 1) || Math.max(Math.abs(a), b, Math.abs(c), d) > 10000) return;
  if (node.op === "+" || node.op === "-") yield* add(a, b, c, d, node.op);
  else yield* multiply(a, b, c, d, node.op === "/");
}

// Each rule replaces one subtree. Evaluation of its ancestors is independent.
export function* alternatives(node: Expr): Generator<Replacement> {
  if (!("left" in node)) {
    yield* rates(node);
    return;
  }
  if (node.left.op === "percent") {
    yield* percentOf(node);
    return;
  }
  yield* precedence(node);
  yield* fractions(node);
  const l = node.left.text,
    r = node.right.text;
  const op = node.op;
  const other = { "+": "−", "-": "+", "*": "÷", "/": "×" }[op];
  if (op !== "*" || node.right.value.b)
    yield {
      code: "wrong-operation",
      text: `(${l}) ${other} (${r})`,
      repair: `Use ${sign(op)} between ${l} and ${r}. That sign determines how the two parts combine.`,
    };
  if (op === "-" || (op === "/" && node.left.value.b))
    yield {
      code: "reversed",
      text: `(${r}) ${sign(op)} (${l})`,
      repair: `Order matters here. Start with ${l}, then use ${r}.`,
    };
  if (op === "+" || op === "-") {
    yield {
      code: "drop-first",
      text: op === "+" ? r : `-(${r})`,
      repair: `Keep the first term, ${l}, as you simplify.`,
    };
    yield {
      code: "unfinished",
      text: l,
      repair: `Include the last term, ${sign(op)} ${r}, to finish.`,
    };
  }
}
