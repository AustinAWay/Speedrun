import { type Route, reduce } from "./diagnosis.ts";
import { change, type Equation, equation, root } from "./expression.ts";
import { inverse, type Linear, plus, scalar, times, unit } from "./linear.ts";

export type Sides = Pick<Equation, "left" | "right">;
type Place = keyof Sides;

export function written({ left, right }: Sides) {
  return `${change(left)} = ${change(right)}`;
}
function pair(place: Place, here: Linear, there: Linear) {
  return place === "left" ? { left: here, right: there } : { left: there, right: here };
}
function opposite(place: Place): Place {
  return place === "left" ? "right" : "left";
}

interface Mistake {
  code: string;
  bad: Sides;
  repair: string;
  line?: string;
}
export interface Move {
  next: Sides;
  why: string;
  mistakes: Mistake[];
  focus?: NonNullable<Route["focus"]>;
}

function cancel(s: Sides, place: Place, variable: boolean): Move {
  const there = opposite(place),
    a = s[place],
    b = s[there];
  const term = variable ? { a: a.a, b: 0n, d: a.d } : scalar(a.b, a.d);
  const here = plus(a, term, -1n),
    oppositeSide = plus(b, term, -1n);
  const right = change(term),
    amount = right.replace(/^[-−]/u, "");
  const undo = right === amount ? `subtract ${amount} from` : `add ${amount} to`;
  const repair = `To cancel ${right} on the ${place}, ${undo} both sides.`;
  const before = variable ? reduce(b.a, b.d) : reduce(b.b, b.d);
  const result = variable
    ? reduce(oppositeSide.a, oppositeSide.d)
    : reduce(oppositeSide.b, oppositeSide.d);
  const by = variable ? reduce(term.a, term.d) : right;
  return {
    next: pair(place, here, oppositeSide),
    why: repair,
    focus: {
      prompt: `On the ${there}, what is ${before} ${by.startsWith("-") ? "+" : "−"} ${by.replace("-", "")}${variable ? " for the new coefficient" : ""}?`,
      value: result,
    },
    mistakes: [
      {
        code: variable ? "add-coefficients" : "same-sign",
        bad: pair(place, here, plus(b, term)),
        repair,
      },
      {
        code: variable ? "lose-term" : "drop-constant",
        bad: pair(place, here, b),
        repair: `The ${place} lost ${right} while the ${there} stayed the same. ${repair}`,
      },
    ],
  };
}

function incomplete(side: Linear, by: Linear, place: Place) {
  if (!side.a || !side.b) return [];
  const { a, b, d } = side,
    constant = scalar(b, d),
    variable = { a, b: 0n, d };
  const errors = [];
  for (const [first, second] of [
    [variable, constant],
    [constant, variable],
  ] as const) {
    errors.push({
      bad: plus(times(first, inverse(by)), second),
      repair: `Division applies to every term. On the ${place}, divide ${change(second)} by ${change(by)} as well.`,
    });
  }
  return errors;
}

function isolate(by: Linear, b: Linear, place: Place): Mistake[] {
  const k = change(by),
    total = change(b);

  const wrong = (code: string, value: Linear, repair: string, operation?: string): Mistake => {
    const bad = pair(place, unit, value);
    if (!operation) return { code, bad, repair };
    const line = place === "left" ? `x = ${operation}` : `${operation} = x`;
    return { code, bad, repair, line };
  };
  const repair = `${k} multiplies x. Divide ${total} by ${k} to get one x.`;
  const candidates = [
    wrong("stop", b, `${total} is the value of ${change({ a: by.b, b: 0n, d: by.d })}. ${repair}`),
    wrong("subtract-factor", plus(b, by, -1n), repair, `${total} − ${k}`),
    wrong("multiply-factor", times(b, by), repair, `${total} × ${k}`),
  ];
  if (b.b)
    candidates.push(
      wrong(
        "invert",
        times(by, inverse(b)),
        `The total is ${total}. Divide that total by ${k}.`,
        `(${k}) ÷ (${total})`,
      ),
    );
  return candidates;
}

function divide(s: Sides, place: Place): Move {
  const there = opposite(place),
    a = s[place],
    b = s[there],
    by = scalar(a.a, a.d);
  const here = times(a, inverse(by)),
    other = times(b, inverse(by));
  const next = pair(place, here, other);
  const why = `Divide every term on both sides by ${change(by)}.`;
  const mistakes: Mistake[] = [];
  if (!a.b && !b.a) mistakes.push(...isolate(by, b, place));
  else mistakes.push({ code: "one-sided-division", bad: pair(place, here, b), repair: why });
  for (const key of [place, there]) {
    for (const issue of incomplete(s[key], by, key)) {
      mistakes.push({
        code: "partial-division",
        bad: { ...next, [key]: issue.bad },
        repair: issue.repair,
      });
    }
  }
  return { next, why, mistakes };
}

// Order matters only for choosing a worked example. The search visits every
// admissible move, including collecting on the right or dividing first.
export function moves(s: Sides, scaled = false): Move[] {
  const places = ["left", "right"] as const;
  const result: Move[] = [];
  if (s.left.a && s.right.a) result.push(cancel(s, "right", true), cancel(s, "left", true));
  for (const key of places) if (s[key].a && s[key].b) result.push(cancel(s, key, false));
  for (const key of places) {
    const { a, b, d } = s[key];
    if (a && a !== d && (!scaled || (!b && !s[opposite(key)].a))) result.push(divide(s, key));
  }
  return result;
}

export function finish(text: string) {
  const start = equation(text);
  const solution = start.solution;
  if (solution === null) {
    throw new Error(
      plus(start.left, start.right, -1n).b
        ? "The x terms cancel and the constants disagree. This equation has no solution."
        : "Both sides are identical for every x. Try an equation with one solution.",
    );
  }
  let s: Sides = start;
  const steps: { why: string; line: string; value: string; prompt: string }[] = [];
  if (written(s).replaceAll(/\s/gu, "") !== text.replaceAll(/\s/gu, "")) {
    steps.push({
      why: "Expand and combine like terms on each side.",
      line: written(s),
      value: solution,
      prompt: "Simplify both sides.",
    });
  }
  for (let n = 0; n < 4; n++) {
    const m = moves(s)[0];
    if (!m) break;
    s = m.next;
    steps.push({
      why: m.why,
      line: written(s),
      value: m.focus?.value ?? solution,
      prompt: m.focus?.prompt ?? "Find the value of x.",
    });
  }
  const answer = `x = ${solution}`;
  if (steps.at(-1)?.line !== answer)
    steps.push({
      why: "Read off the value of x.",
      line: answer,
      value: solution,
      prompt: "What is x?",
    });
  return { solution, steps };
}

export function* paths(state: Sides, before: string[]): Generator<Route> {
  const queue = [{ state, before, scaled: false }];
  const seen = new Set<string>();
  const answer = root(state.left, state.right);
  for (const node of queue) {
    const key = written(node.state);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const move of moves(node.state, node.scaled)) {
      const correction = written(move.next);
      yield* alternatives(move, answer, node.before, correction);
      queue.push({
        state: move.next,
        before: [...node.before, correction],
        scaled: node.scaled || !move.focus,
      });
    }
  }
}

function* alternatives(
  move: Move,
  answer: string | null,
  before: string[],
  correction: string,
): Generator<Route> {
  for (const mistake of move.mistakes) {
    const value = root(mistake.bad.left, mistake.bad.right);
    if (!value || value === answer) continue;
    yield {
      code: mistake.code,
      answer: value,
      line: mistake.line ?? written(mistake.bad),
      step: before.length,
      repair: mistake.repair,
      before: before,
      correction,
      ...(move.focus ? { focus: move.focus } : {}),
    };
  }
}
