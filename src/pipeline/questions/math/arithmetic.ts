import { ratio } from "./diagnosis.ts";
import { problem, route, step } from "./problem.ts";

export function percent(p: number, n: number) {
  const part = (p * n) / 100;
  return problem(
    `${p}% of ${n}`,
    [
      step(
        `What fraction or decimal is ${p}%?`,
        ratio(p, 100),
        `Percent means per hundred. ${p}/100 = ${p / 100}.`,
      ),
      step(
        `How much is that share of ${n}?`,
        part,
        `Multiply the whole by the share. ${n} × ${p / 100} = ${part}.`,
      ),
    ],
    [
      ...rateErrors(p, n),
      route(
        "rate-only",
        ratio(p, 100),
        `${p}/100 as my final answer`,
        1,
        `That is the rate. Multiply it by the whole, ${n}.`,
      ),
      route(
        "remainder",
        n - part,
        `${n} − ${part}`,
        1,
        `You found what remains. The question asks for the part you just subtracted.`,
      ),
      route(
        "increase",
        n + part,
        `${n} + ${part}`,
        1,
        "The question asks for the share alone. Leave out the original whole.",
      ),
      route(
        "divide-rate",
        ratio(n * 100, p),
        `${n} ÷ ${p / 100}`,
        1,
        "You already know the whole. Multiply by the rate to find the part.",
      ),
    ],
    `One percent of ${n} is ${n / 100}. Take ${p} copies to get ${part}.`,
  );
}

export function order(a: number, b: number, c: number, d: number) {
  const product = b * c;
  return problem(
    `${a} + ${b} × ${c} − ${d}`,
    [
      step(
        "What is the multiplication result?",
        product,
        `Multiplication comes first. ${b} × ${c} = ${product}.`,
      ),
      step(
        "What is the sum before subtraction?",
        a + product,
        `Substitute the product. ${a} + ${product} = ${a + product}.`,
      ),
      step(
        "What is the final value?",
        a + product - d,
        `Subtract the last term. ${a + product} − ${d} = ${a + product - d}.`,
      ),
    ],
    [
      ...priorityErrors(a, b, c, d),
      route(
        "drop-first",
        product - d,
        `${product} − ${d}`,
        1,
        `Keep the first term, ${a}, when replacing the multiplication with its value.`,
      ),
      route(
        "add-last",
        a + product + d,
        `${a + product} + ${d}`,
        2,
        "Keep the minus sign on the last term.",
      ),
      route(
        "unfinished",
        a + product,
        `${a} + ${product} as my final answer`,
        2,
        `The first two operations are done. Subtract ${d} to finish.`,
      ),
    ],
    `Combine the signed outer terms. (${a} − ${d}) + ${product} = ${a + product - d}.`,
  );
}

function rateErrors(p: number, n: number) {
  return [
    route("whole-rate", p * n, `${p} × ${n}`, 0, `Convert ${p}% to ${p}/100 before multiplying.`),
    route(
      "tenths",
      ratio(p * n, 10),
      `${p}/10 × ${n}`,
      0,
      "Move the decimal point two places left for percent.",
    ),
  ];
}

function priorityErrors(a: number, b: number, c: number, d: number) {
  return [
    route(
      "left-first",
      (a + b) * c - d,
      `(${a} + ${b}) × ${c} − ${d}`,
      0,
      `Work left to right only among operations of equal priority. Multiply ${b} by ${c} first.`,
    ),
    route(
      "right-first",
      a + b * (c - d),
      `${a} + ${b} × (${c} − ${d})`,
      0,
      "The last subtraction is outside the product. Multiply first.",
    ),
    route(
      "both-first",
      (a + b) * (c - d),
      `(${a} + ${b}) × (${c} − ${d})`,
      0,
      "The original expression has no parentheses. Only the two middle terms multiply.",
    ),
  ];
}
