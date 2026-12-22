import { ratio } from "./diagnosis.ts";
import { problem, route, step } from "./problem.ts";

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}

export function sum(a: number, b: number, c: number, d: number, subtract: boolean) {
  const sign = subtract ? -1 : 1;
  const op = subtract ? "−" : "+";
  const m = (b * d) / gcd(b, d);
  const left = (a * m) / b;
  const right = (c * m) / d;
  const n = left + sign * right;
  const total = a + sign * c;
  const action = subtract ? "Subtract" : "Add";
  return problem(
    `${a}/${b} ${op} ${c}/${d}`,
    [
      step(
        "What is the least common denominator?",
        m,
        `${m} is the smallest positive multiple shared by ${b} and ${d}.`,
      ),
      step(
        `Rewrite ${a}/${b} with denominator ${m}. What is the numerator?`,
        left,
        `Scale both parts by ${m / b}. That gives ${left}/${m}.`,
      ),
      step(
        `Rewrite ${c}/${d} with denominator ${m}. What is the numerator?`,
        right,
        `Scale both parts by ${m / d}. That gives ${right}/${m}.`,
      ),
      step(
        "What is the resulting fraction?",
        ratio(n, m),
        `${action} the counts of equal pieces. (${left} ${op} ${right})/${m} = ${ratio(n, m)}.`,
      ),
    ],
    [
      ...denominatorErrors(a, b, c, d, op, total, sign, m),
      route(
        "unscaled",
        ratio(total, m),
        `${a}/${m} ${op} ${c}/${m}`,
        left === a ? 2 : 1,
        `Changing a denominator changes the value unless you scale its numerator too. Use ${left}/${m} and ${right}/${m}.`,
      ),
      ...combinedErrors(left, right, m, n, op, sign),
    ],
    `The product ${b * d} also works as a denominator. (${a * d} ${op} ${c * b})/${b * d} = ${ratio(n, m)}.`,
  );
}

export function product(a: number, b: number, c: number, d: number, divide: boolean) {
  const u = divide ? d : c;
  const v = divide ? c : d;
  const op = divide ? "÷" : "×";
  const start = divide
    ? [
        step(
          "What is the reciprocal of the second fraction?",
          ratio(d, c),
          `Flip the divisor, ${c}/${d}, to get ${d}/${c}. Change division to multiplication.`,
        ),
      ]
    : [];
  const i = start.length;
  return problem(
    `${a}/${b} ${op} ${c}/${d}`,
    [
      ...start,
      step(
        "Before simplifying, what is the product of the numerators?",
        a * u,
        `Multiply the top numbers. ${a} × ${u} = ${a * u}.`,
      ),
      step(
        "Before simplifying, what is the product of the denominators?",
        b * v,
        `Multiply the bottom numbers. ${b} × ${v} = ${b * v}.`,
      ),
      step(
        "What fraction does that give?",
        ratio(a * u, b * v),
        `Put the top product over the bottom product. ${a * u}/${b * v} = ${ratio(a * u, b * v)}.`,
      ),
    ],
    [...reciprocalErrors(a, b, c, d, divide, u, v), ...multiplicationErrors(a, b, u, v, i)],
    divide
      ? `Check by multiplying your result by the divisor. ${ratio(a * u, b * v)} × ${c}/${d} = ${ratio(a, b)}.`
      : `Check by dividing your result by the second factor. ${ratio(a * u, b * v)} ÷ ${c}/${d} = ${ratio(a, b)}.`,
  );
}

function denominatorErrors(
  a: number,
  b: number,
  c: number,
  d: number,
  op: string,
  total: number,
  sign: number,
  m: number,
) {
  return [
    route(
      "combine-both",
      ratio(total, b + sign * d),
      `(${a} ${op} ${c})/(${b} ${op} ${d})`,
      0,
      `The bottom number names the size of each piece. First make both pieces the same size using denominator ${m}.`,
    ),
    route(
      "keep-left",
      ratio(total, b),
      `(${a} ${op} ${c})/${b}`,
      0,
      `The second fraction counts pieces of size 1/${d}. Convert both fractions to a common unit before combining them.`,
    ),
    route(
      "keep-right",
      ratio(total, d),
      `(${a} ${op} ${c})/${d}`,
      0,
      `The first fraction counts pieces of size 1/${b}. Rewrite both fractions in the same unit first.`,
    ),
  ];
}

function combinedErrors(
  left: number,
  right: number,
  m: number,
  n: number,
  op: string,
  sign: number,
) {
  return [
    route(
      "wrong-operation",
      ratio(left - sign * right, m),
      `${left}/${m} ${sign < 0 ? "+" : "−"} ${right}/${m}`,
      3,
      `Your units match. Keep the original operation (${op}) between the numerators.`,
    ),
    route(
      "combine-denominators",
      ratio(n, m + m),
      `(${left} ${op} ${right})/(${m} + ${m})`,
      3,
      `Both fractions already name the same size of piece. Keep the denominator ${m}.`,
    ),
  ];
}

function reciprocalErrors(
  a: number,
  b: number,
  c: number,
  d: number,
  divide: boolean,
  u: number,
  v: number,
) {
  return [
    route(
      divide ? "no-flip" : "flip-second",
      ratio(a * v, b * u),
      `${a}/${b} × ${v}/${u}`,
      0,
      divide
        ? "Division needs the reciprocal of the second fraction."
        : "This is multiplication. Keep both fractions as written.",
    ),
    ...(divide
      ? [
          route(
            "flip-first",
            ratio(b * c, a * d),
            `${b}/${a} × ${c}/${d}`,
            0,
            "Keep the first fraction. Take the reciprocal of the divisor only.",
          ),
          route(
            "flip-both",
            ratio(b * d, a * c),
            `${b}/${a} × ${d}/${c}`,
            0,
            "Only the divisor needs to flip. Leave the first fraction unchanged.",
          ),
        ]
      : []),
  ];
}

function multiplicationErrors(a: number, b: number, u: number, v: number, i: number) {
  return [
    route(
      "add-tops",
      ratio(a + u, b * v),
      `(${a} + ${u})/(${b} × ${v})`,
      i,
      `Multiply the top numbers together. ${a} × ${u} = ${a * u}.`,
    ),
    route(
      "add-bottoms",
      ratio(a * u, b + v),
      `(${a} × ${u})/(${b} + ${v})`,
      i + 1,
      `Multiply the bottom numbers together. ${b} × ${v} = ${b * v}.`,
    ),
    route(
      "drop-bottom",
      a * u,
      `${a} × ${u} = ${a * u} as the final result`,
      i + 1,
      "That is the numerator. You still need the denominator.",
    ),
  ];
}
