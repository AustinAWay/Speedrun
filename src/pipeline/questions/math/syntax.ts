import { inverse, type Linear, notation, plus, scalar, times, unit } from "./linear.ts";

// Preserve the written structure alongside the exact value. The tracer can change
// one operation inside a larger expression and replay precisely that change.
interface Part {
  start: number;
  end: number;
  text: string;
  value: Linear;
}
export type Expr = Part &
  (
    | { op: "literal" }
    | { op: "negative" | "group" | "percent"; child: Expr }
    | { op: "+" | "-" | "*" | "/"; left: Expr; right: Expr }
  );

class Reader {
  tokens: RegExpExecArray[];
  at = 0;
  source: string;
  constructor(raw: string) {
    this.source = notation(raw)
      .toLowerCase()
      .replaceAll(/÷\s*(\d+)\s*\/\s*(\d+)/gu, "/($1/$2)")
      .replaceAll("÷", "/");
    this.tokens = Array.from(this.source.matchAll(/\d+\.?\d*|\.\d+|\S/gu));
  }
  peek() {
    return this.tokens[this.at]?.[0] ?? "";
  }
  start() {
    return this.tokens[this.at]?.index ?? this.source.length;
  }
  part(start: number, value: Linear) {
    const t = this.tokens[this.at - 1];
    if (!t) throw new Error("Enter a number or x.");
    const end = t.index + t[0].length;
    return { start, end, text: this.source.slice(start, end), value };
  }
  read() {
    const result = this.sum();
    if (this.at !== this.tokens.length) throw new Error("Check the operators and parentheses.");
    return result;
  }
  sum(): Expr {
    let left = this.product();
    for (;;) {
      const op = this.peek();
      if (op !== "+" && op !== "-") return left;
      this.at++;
      const right = this.product();
      const value = plus(left.value, right.value, op === "+" ? 1n : -1n);
      left = { ...this.part(left.start, value), op, left, right };
    }
  }
  product(): Expr {
    let left = this.atom();
    for (;;) {
      const next = this.peek();
      if (next === "*" || next === "/") this.at++;
      else if (next !== "(" && next !== "x") return left;
      const right = this.atom();
      if (next === "/" && ["(", "x"].includes(this.peek())) {
        throw new Error("Use parentheses to make the denominator clear.");
      }
      const op = next === "/" ? "/" : "*";
      const value = times(left.value, op === "/" ? inverse(right.value) : right.value);
      left = { ...this.part(left.start, value), op, left, right };
    }
  }
  atom(): Expr {
    const start = this.start(),
      token = this.peek();
    this.at++;
    if (token === "+") return this.atom();
    if (token === "-") {
      const child = this.atom();
      return { ...this.part(start, times(scalar(-1n), child.value)), op: "negative", child };
    }
    if (token === "x") return { ...this.part(start, unit), op: "literal" };
    if (token === "(") {
      const child = this.sum();
      if (this.peek() !== ")") throw new Error("Close the parentheses.");
      this.at++;
      return { ...this.part(start, child.value), op: "group", child };
    }
    if (!/^\d|^\.\d/u.test(token)) throw new Error("Use numbers, x, parentheses and + − × ÷ or /.");
    const d = 10n ** BigInt(token.split(".")[1]?.length ?? 0);
    const n = BigInt(token.replace(".", ""));
    const number: Expr = { ...this.part(start, scalar(n, d)), op: "literal" };
    if (this.peek() !== "%") return number;
    this.at++;
    return { ...this.part(start, scalar(n, 100n * d)), op: "percent", child: number };
  }
}

export function readExpression(text: string) {
  return new Reader(text).read();
}

export function* walk(e: Expr): Generator<Expr> {
  yield e;
  if ("child" in e) yield* walk(e.child);
  if ("left" in e) {
    yield* walk(e.left);
    yield* walk(e.right);
  }
}

export function replace(root: Expr, part: Expr, text: string) {
  return (
    root.text.slice(0, part.start - root.start) + text + root.text.slice(part.end - root.start)
  );
}

export function unwrap(e: Expr): Expr {
  return e.op === "group" ? unwrap(e.child) : e;
}

// Ignore redundant grouping, but preserve every operator and the original
// operands. The values 2/3 and 6/9 have different written structures.
export function structure(node: Expr): string {
  if (node.op === "literal") return node.text;
  if (node.op === "group") return structure(node.child);
  if ("child" in node) return `${node.op}(${structure(node.child)})`;
  return `(${structure(node.left)}${node.op}${structure(node.right)})`;
}

export function signature(line: string) {
  try {
    return notation(line)
      .split("=")
      .map((s) => structure(readExpression(s)))
      .join("=");
  } catch {
    return line.trim();
  }
}
