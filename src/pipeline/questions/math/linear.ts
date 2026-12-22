// (a*x + b) / d. A constant is just an affine expression with a=0.
export type Linear = { a: bigint; b: bigint; d: bigint };
export const unit: Linear = { a: 1n, b: 0n, d: 1n };
export const scalar = (b: bigint, d = 1n): Linear => ({ a: 0n, b, d });

export function plus(l: Linear, r: Linear, sign = 1n): Linear {
  return { a: l.a * r.d + sign * r.a * l.d, b: l.b * r.d + sign * r.b * l.d, d: l.d * r.d };
}

export function times(l: Linear, r: Linear): Linear {
  if (l.a && r.a) throw new Error("Keep each expression linear in x.");
  return { a: l.a * r.b + l.b * r.a, b: l.b * r.b, d: l.d * r.d };
}

export function inverse(l: Linear) {
  if (l.a || !l.b) throw new Error("Divide only by a nonzero number.");
  return scalar(l.d, l.b);
}

export function rational(value: string) {
  const [n, d] = value.split("/");
  return scalar(BigInt(n ?? "0"), BigInt(d ?? "1"));
}

export function notation(raw: string) {
  if (raw.length > 240) throw new Error("Break that line into shorter steps.");
  return raw
    .trim()
    .replaceAll(/[–−]/gu, "-")
    .replaceAll(/[×⋅·]/gu, "*")
    .replaceAll(/\\(?:times|cdot)\b/gu, "*")
    .replaceAll(/\\div\b/gu, "÷")
    .replaceAll(/\\(?:left|right)\b/gu, "")
    .replaceAll(/\\(?:d?frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gu, "(($1)/($2))")
    .replaceAll(/%\s*(?:of\b\s*)?(?=\d|\()/giu, "%*")
    .replaceAll("⁄", "/")
    .replaceAll("＝", "=");
}
