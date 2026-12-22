import { type Problem, parseAnswer, reduce } from "./diagnosis.ts";
import { type Equation, equation, expression, notation } from "./expression.ts";

import { imbalance } from "./proof.ts";

function numericLine(line: string) {
  if (/[xX]/u.test(notation(line))) throw new Error("Use numbers here. To multiply, type * or ×.");
  const n = expression(line);
  return reduce(n.b, n.d);
}

function calculation(problem: Problem, line: string) {
  const parts = notation(line).replace(/^=\s*/u, "").split("=");
  for (const part of parts) {
    const value = numericLine(part);
    if (value !== problem.answer)
      return {
        kind: "wrong",
        reason: `This step gives ${value}. Check how the numbers changed.`,
        value,
      } as const;
  }
  const last = parts.at(-1) ?? "";
  return { kind: "valid", previous: null, done: parseAnswer(last) !== null } as const;
}

function checkLine(problem: Problem, line: string, previous: Equation | null) {
  if (line.length > 100) throw new Error("Use at most 100 characters per line.");
  if (!previous) return calculation(problem, line);
  const next = equation(parseAnswer(line) !== null ? `x = ${line}` : line);
  if (next.solution !== problem.answer)
    return { kind: "wrong", reason: imbalance(previous, next), value: next.solution } as const;
  return { kind: "valid", previous: next, done: next.isolated } as const;
}

export function checkWork(problem: Problem, raw: string, from = problem.expression) {
  const lines = raw.split(/\r?\n/u).map((t) => t.trim());
  if (!raw.trim() || lines.length > 15)
    return { kind: "invalid", line: 1, reason: "Enter 1 to 15 lines of work." } as const;
  let previous = problem.ask === "Solve for x" ? equation(from) : null;
  let done = false;
  for (const [i, line] of lines.entries()) {
    if (!line) continue;
    try {
      const r = checkLine(problem, line, previous);
      if (r.kind === "wrong") return { ...r, line: i + 1 };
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
