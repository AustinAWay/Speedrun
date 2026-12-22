import { type Checkpoint, type Problem, type Route, ratio } from "./diagnosis.ts";

export function step(prompt: string, value: number | string, why: string): Checkpoint {
  return { prompt, value: String(value), why };
}

export function route(
  code: string,
  answer: number | string,
  line: string,
  step: number,
  repair: string,
): Route {
  return { code, answer: String(answer), line, step, repair };
}

export function problem(
  expression: string,
  steps: Checkpoint[],
  routes: Route[],
  alternative: string,
  ask = "Calculate the value",
): Problem {
  const answer = steps.at(-1)?.value;
  if (!answer || routes.some((r) => !steps[r.step])) throw new Error("Invalid math path");
  return {
    ask,
    expression,
    answer,
    steps,
    routes: routes.filter((r) => r.answer !== answer),
    alternative,
  };
}

export function signed(b: number) {
  return b < 0 ? `− ${-b}` : `+ ${b}`;
}

export function division(ax: number, a: number) {
  return step(
    "What is x?",
    ratio(ax, a),
    `Divide both sides by ${a}. You get x = ${ax} ÷ ${a} = ${ratio(ax, a)}.`,
  );
}

export function finish(ax: number, a: number, index: number) {
  return [
    route(
      "stop",
      ax,
      `${a}x = ${ax}, so x = ${ax}`,
      index,
      `You found the value of ${a} copies of x. Divide by ${a} to get one copy.`,
    ),
    route(
      "subtract-factor",
      ax - a,
      `x = ${ax} − ${a}`,
      index,
      `${a}x means multiplication. Undo it by dividing both sides by ${a}.`,
    ),
    route(
      "multiply-factor",
      ax * a,
      `x = ${ax} × ${a}`,
      index,
      `Multiplying again makes the factor larger. Divide both sides by ${a} to cancel it.`,
    ),
    route(
      "invert",
      ratio(a, ax),
      `x = ${a}/${ax}`,
      index,
      `The total, ${ax}, goes on top. Split it into ${a} equal groups.`,
    ),
  ];
}
