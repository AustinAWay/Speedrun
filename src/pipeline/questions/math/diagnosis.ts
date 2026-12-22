export interface Checkpoint {
  prompt: string;
  value: string;
  why: string;
}

export interface Route {
  code: string;
  answer: string;
  line: string;
  step: number;
  repair: string;
  // Verified work before the first illegal move. Only the newly proposed line
  // changes the value or solution. Following it to completion gives answer.
  before?: string[];
  correction?: string;
  focus?: { prompt: string; value: string };
}

export interface Problem {
  bankId?: string;
  variant?: number;
  probeSources?: string[];
  ask: string;
  expression: string;
  answer: string;
  steps: Checkpoint[];
  routes: Route[];
  alternative: string;
}

// The browser and the generator share the same exact arithmetic. Never evaluate student text.
export function reduce(n: bigint, d: bigint) {
  if (!d) throw new Error("A denominator cannot be zero.");
  if (d < 0n) return reduce(-n, -d);
  let a = n < 0n ? -n : n;
  let b = d;
  while (b) [a, b] = [b, a % b];
  return d === a ? String(n / a) : `${n / a}/${d / a}`;
}

export function ratio(n: number, d = 1): string {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0)
    throw new Error("Expected a ratio of integers with a nonzero denominator");
  return reduce(BigInt(n), BigInt(d));
}

export function parseAnswer(raw: string, equation = false): string | null {
  if (raw.length > 80) return null;
  const text = raw.trim().replaceAll("−", "-").replaceAll("⁄", "/");
  const value = equation ? text.replace(/^x\s*=\s*/iu, "") : text;
  const fraction = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/u.exec(value);
  if (fraction?.[1] && fraction[2]) {
    const d = BigInt(fraction[2]);
    return d ? reduce(BigInt(fraction[1]), d) : null;
  }
  const mixed = /^([+-]?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/u.exec(value);
  if (mixed?.[2] && mixed[3] && mixed[4]) {
    const d = BigInt(mixed[4]);
    const n = BigInt(mixed[3]);
    if (n >= d) return null;
    return reduce((BigInt(mixed[2]) * d + n) * (mixed[1] === "-" ? -1n : 1n), d);
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(value)) return null;
  return reduce(BigInt(value.replace(".", "")), 10n ** BigInt(value.split(".")[1]?.length ?? 0));
}

export function diagnose(problem: Problem, input: string) {
  const answer = parseAnswer(input, problem.ask === "Solve for x");
  if (answer === null) return { kind: "invalid" } as const;
  if (answer === problem.answer) return { kind: "correct" } as const;
  const candidates = problem.routes.filter((r) => r.answer === answer);
  if (!candidates.length) return { kind: "unknown" } as const;
  return { kind: "check", candidates } as const;
}

// Prefer a follow-up that can distinguish the confirmed error from other modeled paths.
export function followup(pending: Problem[], code: string) {
  if (!code) return -1;
  const unique = pending.findIndex((q) => {
    const candidate = q.routes.find((r) => r.code === code);
    return candidate && q.routes.filter((r) => r.answer === candidate.answer).length === 1;
  });
  return unique >= 0 ? unique : pending.findIndex((q) => q.routes.some((r) => r.code === code));
}
