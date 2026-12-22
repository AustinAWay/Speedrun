import { type Problem, reduce } from "./diagnosis.ts";

// An affine expression (a*x + b) / d. All denominators are constant.
// This restricted grammar also handles purely numerical work.
type Linear = { a: bigint; b: bigint; d: bigint };
const unit: Linear = { a: 1n, b: 0n, d: 1n };

function plus(l: Linear, r: Linear, sign = 1n): Linear {
  return { a: l.a * r.d + sign * r.a * l.d, b: l.b * r.d + sign * r.b * l.d, d: l.d * r.d };
}

function times(l: Linear, r: Linear): Linear {
  if (l.a && r.a) throw new Error("Keep each expression linear in x.");
  return { a: l.a * r.b + l.b * r.a, b: l.b * r.b, d: l.d * r.d };
}

function inverse(l: Linear) {
  if (l.a || !l.b) throw new Error("Divide only by a nonzero number.");
  return { a: 0n, b: l.d, d: l.b };
}

class Expression {
  tokens: string[];
  at = 0;
  constructor(raw: string) {
    const source = raw
      .toLowerCase()
      .replaceAll("−", "-")
      .replaceAll("×", "*")
      .replaceAll(/÷\s*(\d+)\s*\/\s*(\d+)/gu, "/($1/$2)")
      .replaceAll("÷", "/")
      .replaceAll("⁄", "/");
    this.tokens = source.match(/\d+\.?\d*|\.\d+|\S/gu) ?? [];
  }
  read() {
    const value = this.sum();
    if (this.at !== this.tokens.length) throw new Error("Check the operators and parentheses.");
    return value;
  }
  sum(): Linear {
    let value = this.product();
    while (this.tokens[this.at] === "+" || this.tokens[this.at] === "-") {
      const sign = this.tokens[this.at++] === "+" ? 1n : -1n;
      value = plus(value, this.product(), sign);
    }
    return value;
  }
  divisor(value: Linear) {
    if (["(", "x"].includes(this.tokens[this.at] ?? ""))
      throw new Error("Use parentheses to make the denominator clear.");
    return inverse(value);
  }
  product() {
    let value = this.atom();
    for (;;) {
      const op = this.tokens[this.at];
      if (op === "*" || op === "/") {
        this.at++;
        const right = this.atom();
        value = times(value, op === "/" ? this.divisor(right) : right);
      } else if (["(", "x"].includes(op ?? "")) value = times(value, this.atom());
      else return value;
    }
  }
  atom(): Linear {
    const token = this.tokens[this.at++];
    if (token === "x") return unit;
    if (token === "+") return this.atom();
    if (token === "-") return times({ a: 0n, b: -1n, d: 1n }, this.atom());
    if (token === "(") {
      const value = this.sum();
      if (this.tokens[this.at++] !== ")") throw new Error("Close the parentheses.");
      return value;
    }
    if (!token || !/^\d|^\.\d/u.test(token))
      throw new Error("Use numbers, x, parentheses and + − × ÷ or /.");
    const d = 10n ** BigInt(token.split(".")[1]?.length ?? 0);
    return { a: 0n, b: BigInt(token.replace(".", "")), d };
  }
}

interface Equation {
  left: Linear;
  right: Linear;
  solution: string | null;
  isolated: boolean;
}

function equation(text: string): Equation {
  const pieces = text.split("=");
  if (pieces.length !== 2) throw new Error("Write one equation per line, such as 2x = 8.");
  const left = new Expression(pieces[0] ?? "").read();
  const right = new Expression(pieces[1] ?? "").read();
  const diff = plus(left, right, -1n);
  const solution = diff.a ? reduce(-diff.b, diff.a) : null;
  const isolated = pieces.some((t) => t.trim().toLowerCase() === "x") && (!left.a || !right.a);
  return { left, right, solution, isolated };
}

function change(l: Linear) {
  if (!l.a) return reduce(l.b, l.d);
  const coeff = reduce(l.a, l.d);
  const term = coeff === "1" ? "x" : coeff === "-1" ? "−x" : `${coeff}x`;
  if (!l.b) return term;
  const b = reduce(l.b, l.d);
  return `${term} ${b.startsWith("-") ? "−" : "+"} ${b.replace("-", "")}`;
}

function imbalance(prev: Equation, next: Equation) {
  if (next.solution === null)
    return "The x terms cancel here. This line no longer singles out one value of x.";
  const left = plus(next.left, prev.left, -1n);
  const right = plus(next.right, prev.right, -1n);
  if (!left.a && !right.a)
    return `The left side changed by ${change(left)} and the right by ${change(right)}. Add or subtract the same amount on both sides.`;
  if (!prev.right.a && !next.right.a && prev.left.a && !prev.left.b && !next.left.b) {
    const factor = reduce(next.left.a * prev.left.d, prev.left.a * next.left.d);
    return `You scaled the left side by ${factor}. Multiply the right side by that same factor.`;
  }
  return `The two sides changed by different expressions (left: ${change(left)}, right: ${change(right)}). Recheck the signs and apply the operation to both sides.`;
}

function numericLine(line: string) {
  if (/[xX]/u.test(line)) throw new Error("Use numerical expressions only.");
  const n = new Expression(line).read();
  return reduce(n.b, n.d);
}

function checkLine(problem: Problem, line: string, previous: Equation | null) {
  if (line.length > 100) throw new Error("Use at most 100 characters per line.");
  if (!previous) {
    const value = numericLine(line);
    if (value !== problem.answer)
      return {
        kind: "wrong",
        reason: `This line evaluates to ${value}. Check which operation or value changed.`,
        value,
      } as const;
    return {
      kind: "valid",
      previous: null,
      done: /^[+-]?(?:\d+\.?\d*|\.\d+)(?:\s*\/\s*\d+)?$/u.test(line.replaceAll("−", "-")),
    } as const;
  }
  const next = equation(line);
  if (next.solution !== problem.answer)
    return { kind: "wrong", reason: imbalance(previous, next), value: next.solution } as const;
  return { kind: "valid", previous: next, done: next.isolated } as const;
}

export function checkWork(problem: Problem, raw: string) {
  const lines = raw.split(/\r?\n/u).map((t) => t.trim());
  if (!raw.trim() || lines.length > 15)
    return { kind: "invalid", line: 1, reason: "Enter 1 to 15 lines of work." } as const;
  let previous = problem.ask === "Solve for x" ? equation(problem.expression) : null;
  let done = false;
  for (const [i, line] of lines.entries()) {
    if (!line) continue;
    try {
      const r = checkLine(problem, line, previous);
      if (r.kind === "wrong") return { ...r, line: i + 1, reason: repair(problem, line, r) };
      previous = r.previous;
      done = r.done;
    } catch (e) {
      return {
        kind: "invalid",
        line: i + 1,
        reason: e instanceof Error ? e.message : "Check the notation.",
      } as const;
    }
  }
  return done ? ({ kind: "complete" } as const) : ({ kind: "continue" } as const);
}

function repair(p: Problem, text: string, r: { value: string | null; reason: string }) {
  const normalize = (s: string) =>
    s.toLowerCase().replaceAll(/\s/gu, "").replaceAll("−", "-").replaceAll("×", "*");
  const route = p.routes.find(
    (candidate) => candidate.answer === r.value && normalize(candidate.line) === normalize(text),
  );
  return route ? route.repair : r.reason;
}
