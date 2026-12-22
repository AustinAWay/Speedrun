import { ratio } from "./diagnosis.ts";
import { division, finish, problem, route, signed, step } from "./problem.ts";

export function linear(a: number, b: number, x: number) {
  const ax = a * x;
  const c = ax + b;
  const undo = `Apply ${signed(-b)} to both sides. ${c} ${signed(-b)} = ${ax}.`;
  return problem(
    `${a}x ${signed(b)} = ${c}`,
    [step(`What is ${a}x after you undo the constant?`, ax, undo), division(ax, a)],
    [
      route(
        "same-sign",
        ratio(c + b, a),
        `${a}x = ${c} ${signed(b)}`,
        0,
        `The constant is ${b}. Cancel it with the opposite operation on both sides.`,
      ),
      route(
        "drop-constant",
        ratio(c, a),
        `${a}x = ${c}`,
        0,
        `Removing ${b} from the left also changes the right. ${undo}`,
      ),
      route(
        "partial-division",
        ratio(c - a * b, a),
        `x ${signed(b)} = ${ratio(c, a)}`,
        0,
        `Dividing first works if you divide every term. The constant becomes ${ratio(b, a)}.`,
      ),
      ...finish(ax, a, 1),
    ],
    `Divide every term by ${a} first. Then x ${signed(b).slice(0, 1)} ${ratio(Math.abs(b), a)} = ${ratio(c, a)}. Undo the constant to get x = ${x}.`,
    "Solve for x",
  );
}

export function distribute(a: number, b: number, x: number) {
  const c = a * (x + b);
  const ax = a * x;
  return problem(
    `${a}(x ${signed(b)}) = ${c}`,
    [
      step(
        "What is the signed constant after expanding?",
        a * b,
        `Multiply both terms by ${a}. The left side becomes ${a}x ${signed(a * b)}.`,
      ),
      step(
        `What is ${a}x after undoing that constant?`,
        ax,
        `Use the opposite operation on both sides. ${c} ${signed(-a * b)} = ${ax}.`,
      ),
      division(ax, a),
    ],
    [
      ...expansionErrors(a, b, c),
      route(
        "same-sign",
        x + 2 * b,
        `${a}x = ${c} ${signed(a * b)}`,
        1,
        `Cancel ${a * b} using its opposite, ${-a * b}, on both sides.`,
      ),
      route(
        "stop-at-group",
        x + b,
        `x ${signed(b)} = ${x + b}, so x = ${x + b}`,
        1,
        `Dividing first gives the whole group. Apply ${signed(-b)} to isolate x.`,
      ),
      ...finish(ax, a, 2),
    ],
    `Divide by ${a} before expanding. This gives x ${signed(b)} = ${x + b}, so x = ${x}.`,
    "Solve for x",
  );
}

export function bothSides(a: number, b: number, x: number, k: number) {
  const c = a * x + b;
  const left = a + k;
  return problem(
    `${left}x ${signed(b)} = ${k}x ${signed(c)}`,
    [
      step(
        "After moving the x terms to the left, what is the coefficient of x?",
        a,
        `Subtract ${k}x from both sides. ${left}x − ${k}x = ${a}x.`,
      ),
      step(
        `What is ${a}x after undoing the constant?`,
        a * x,
        `Apply ${signed(-b)} on both sides. ${c} ${signed(-b)} = ${a * x}.`,
      ),
      division(a * x, a),
    ],
    [
      ...coefficientErrors(a, b, x, left, k, c),
      route(
        "same-sign",
        ratio(c + b, a),
        `${a}x = ${c} ${signed(b)}`,
        1,
        `Cancel the constant by applying ${signed(-b)} to both sides.`,
      ),
      ...finish(a * x, a, 2),
    ],
    `Move the constant first. ${left}x = ${k}x + ${a * x}. Subtract ${k}x, then divide by ${a}.`,
    "Solve for x",
  );
}

function expansionErrors(a: number, b: number, c: number) {
  return [
    route(
      "partial-distribution",
      ratio(c - b, a),
      `${a}x ${signed(b)} = ${c}`,
      0,
      `The ${a} multiplies both x and ${b}. The constant becomes ${a * b}.`,
    ),
    route(
      "only-constant",
      c - a * b,
      `x ${signed(a * b)} = ${c}`,
      0,
      `You multiplied the constant. Multiply x by ${a} as well.`,
    ),
  ];
}

function coefficientErrors(a: number, b: number, x: number, left: number, k: number, c: number) {
  return [
    route(
      "add-coefficients",
      ratio(a * x, left + k),
      `${left + k}x ${signed(b)} = ${c}`,
      0,
      `Subtract ${k}x on both sides to remove it from the right. The left coefficient decreases.`,
    ),
    route(
      "lose-term",
      ratio(a * x, left),
      `${left}x ${signed(b)} = ${c}`,
      0,
      `The ${k}x on the right must also be subtracted on the left.`,
    ),
    route(
      "reverse-difference",
      -x,
      `${-a}x = ${c} ${signed(-b)}`,
      0,
      `Keep the same subtraction order. On the left, ${left} − ${k} = ${a}.`,
    ),
  ];
}
