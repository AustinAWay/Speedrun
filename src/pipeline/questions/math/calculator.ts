import { type Checkpoint, type Problem, parseAnswer, type Route } from "./diagnosis.ts";
import { change } from "./expression.ts";
import { fractionSteps } from "./fraction-steps.ts";
import { alternatives } from "./number-rules.ts";
import { type Expr, readExpression, replace, unwrap, walk } from "./syntax.ts";

function atomic(e: Expr) {
  return parseAnswer(unwrap(e).text) !== null;
}

export function reductions(tree: Expr) {
  return [...walk(tree)].filter(
    (e) => e.op === "percent" || ("left" in e && !atomic(e) && atomic(e.left) && atomic(e.right)),
  );
}

function sub(tree: Expr, node: Expr, patch: string) {
  if (node === tree) return patch;
  return replace(tree, node, `(${patch})`);
}

function render(value: string) {
  return value.replaceAll("*", " × ").replaceAll("-", "−").replaceAll(/ +/gu, " ").trim();
}

export function calculateSteps(expression: string) {
  let tree = readExpression(expression);
  const answer = change(tree.value);
  const steps: Checkpoint[] = [];
  for (let i = 0; i < 32; i++) {
    const node = reductions(tree)[0];
    if (!node) break;
    const value = change(node.value);
    const text = render(node.text);
    const why = node.op === "percent" ? "Divide by 100. " : "";
    const detailed = fractionSteps(node);
    if (detailed.length) steps.push(...detailed);
    else steps.push({ prompt: `Work out ${text} first.`, value, why: `${why}${text} = ${value}.` });
    tree = readExpression(sub(tree, node, value));
  }
  if (!steps.length || steps.at(-1)?.value !== answer) {
    steps.push({
      prompt: "Simplify the expression.",
      value: answer,
      why: `${render(tree.text)} = ${answer}.`,
    });
  }
  return steps;
}

function* atNode(tree: Expr, node: Expr, before: string[]): Generator<Route> {
  for (const { text, ...rule } of alternatives(node)) {
    const line = render(sub(tree, node, text));
    if (line.length > 100) continue;
    try {
      const answer = change(readExpression(line).value);
      const correction = render(sub(tree, node, change(node.value)));
      yield { ...rule, answer, before, line, correction, step: before.length };
    } catch {
      // A changed denominator may now be zero. It cannot explain a numerical answer.
    }
  }
}

// Explore different valid evaluation orders. Bound the number of states, so a
// long paste with many independent subexpressions can't freeze the notebook.
export function calculationRoutes(source: string) {
  const tree = readExpression(source),
    key = change(tree.value);
  const routes = new Map<string, Route>();
  const queue: State[] = [{ tree, before: [] }];
  const seen = new Set([tree.text]);
  for (const state of queue) {
    for (const r of candidates(state.tree, state.before)) {
      if (r.answer === key) continue;
      const id = JSON.stringify([r.code, r.answer, r.repair]);
      if (!routes.has(id)) routes.set(id, r);
    }
    enqueue(queue, seen, state, key);
  }
  return [...routes.values()];
}

export function compileCalculation(expression: string): Problem {
  if (/[xX]/u.test(expression)) throw new Error("An expression with x needs an equals sign.");
  const answer = change(readExpression(expression).value);
  return {
    ask: "Calculate the value",
    expression,
    answer,
    steps: calculateSteps(expression),
    routes: calculationRoutes(expression),
    alternative: "Check each intermediate expression against the original value.",
  };
}

function* candidates(tree: Expr, before: string[]) {
  for (const node of walk(tree)) {
    if (!atomic(node)) yield* atNode(tree, node, before);
  }
}
interface State {
  tree: Expr;
  before: string[];
}
function enqueue(queue: State[], seen: Set<string>, state: State, key: string) {
  for (const node of reductions(state.tree)) {
    if (queue.length >= 20) break;
    const line = sub(state.tree, node, change(node.value));
    if (seen.has(line) || line.length > 100) continue;
    seen.add(line);
    if (parseAnswer(line) !== null) continue;
    const next = readExpression(line);
    if (change(next.value) === key)
      queue.push({ tree: next, before: [...state.before, render(line)] });
  }
}
