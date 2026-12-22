import { moves, written } from "./algebra.ts";
import { type Problem, parseAnswer, type Route, reduce } from "./diagnosis.ts";
import { change, equation, plus } from "./expression.ts";
import {
  activeRoutes,
  confirmed,
  type Feedback,
  hypotheses,
  observed,
  substituted,
} from "./feedback.ts";
import { numericalHint, numericalSlip } from "./number-coach.ts";

function action(amount: string) {
  return amount.startsWith("-") ? `subtract ${amount.slice(1)} from` : `add ${amount} to`;
}

function nextMove(line: string) {
  const state = equation(line);
  if (/[()]/u.test(line) && !written(state).includes("("))
    return "Expand the parentheses. Multiply every term inside by the factor outside, keeping its sign.";
  return moves(state)[0]?.why ?? "Simplify both sides to get one value for x.";
}

export function hint(problem: Problem, work: string[], level: number) {
  const last = work.at(-1) ?? problem.expression;
  if (problem.ask !== "Solve for x") return numericalHint(last, level);
  if (level === 1) return nextMove(last);
  const state = equation(last),
    first = moves(state)[0];
  if (first?.focus) {
    const delta = change(plus(first.next.left, state.left, -1n));
    const op = /^[-−]/u.test(delta) ? "−" : "+";
    const term = delta.replace(/^[-−]/u, "");
    return `${change(state.left)} ${op} ${term} = ${change(state.right)} ${op} ${term}. Simplify each side.`;
  }
  if (!first) return "Simplify the side opposite x.";
  const variable = state.left.a ? state.left : state.right;
  const constant = state.left.a ? state.right : state.left;
  return `Think of ${change(variable)} as (${reduce(variable.a, variable.d)}) × x. What is ${change(constant)} divided by ${reduce(variable.a, variable.d)}?`;
}

function changes(left: string, right: string) {
  if (left === "0")
    return `Only the right side changed. To keep the balance, ${action(right)} the left side too.`;
  return `To match the change on the left, ${action(left)} the right side as well.`;
}

function transition(prev: string, line: string, value: string | null, reason: string): Feedback {
  const start = equation(prev);
  const end = equation(parseAnswer(line) !== null ? `x=${line}` : line);
  if (value === null) return { title: "The x terms cancel", body: reason };
  const l = plus(end.left, start.left, -1n),
    r = plus(end.right, start.right, -1n);
  if (!l.a && !r.a) {
    const evidence = `Left ${change(l)}   ·   Right ${change(r)}`;
    return {
      title: "The sides changed by different amounts",
      evidence,
      body: changes(change(l), change(r)),
      trial: value,
    };
  }
  if (!start.left.b && start.left.a && !start.right.a && end.isolated) {
    const a = reduce(start.left.a, start.left.d),
      b = change(start.right);
    if (a !== "1")
      return {
        title:
          value === b ? `${b} is the value of ${change(start.left)}` : "Check the last division",
        evidence: substituted(prev, value),
        trial: value,
        body: `${change(start.left)} means ${a} times x. Divide ${b} by ${a} to find x.`,
        ...(value === b ? { code: "stop" } : {}),
      };
  }
  return {
    title: "This line changes the solution",
    evidence: substituted(prev, value),
    trial: value,
    body: reason,
  };
}

function directAnswer(text: string, algebra: boolean) {
  if (parseAnswer(text, algebra) !== null) return true;
  return algebra && parseAnswer(text.replace(/\s*=\s*x$/iu, "")) !== null;
}

export function feedback(
  p: Problem,
  prior: string[],
  input: string,
  v: string | null,
  reason: string,
): Feedback {
  const algebra = p.ask === "Solve for x",
    previous = prior.at(-1);
  const from = previous ?? p.expression;
  const direct = directAnswer(input, algebra);
  const routes = activeRoutes(p, previous);
  const candidates = routes.filter((r) => r.answer === v);
  if (!direct || (previous && input.includes("=") && input.includes("/"))) {
    const match = observed(candidates, input, algebra);
    if (match) return { ...confirmed(match), ...(v && algebra ? { trial: v } : {}) };
  }
  if (direct && v && candidates.length) {
    return answerFeedback(p, v, previous, candidates, routes.length);
  }
  if (!algebra) return numericalSlip(from, input, v, reason);
  if (v && direct && !previous)
    return {
      title: "The two sides don’t balance",
      evidence: substituted(from, v),
      trial: v,
      body: "I can’t tell which step led here. Enter your line before this one and I’ll check it.",
    };
  return transition(from, input, v, reason);
}

function answerFeedback(
  p: Problem,
  v: string,
  previous: string | undefined,
  candidates: Route[],
  size: number,
) {
  const exact = candidates.length === 1 ? candidates[0] : undefined;
  if (
    previous &&
    p.ask === "Solve for x" &&
    exact &&
    !exact.before?.length &&
    ["stop", "same-sign"].includes(exact.code)
  ) {
    return { ...confirmed(exact), evidence: substituted(previous, v), trial: v };
  }
  return hypotheses(p, v, candidates, size);
}
