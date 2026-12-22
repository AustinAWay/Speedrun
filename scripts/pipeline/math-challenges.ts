// Independent synthetic student transcripts. These builders intentionally
// import no tutor code, problem templates, arithmetic helpers or route lists.
export interface Challenge {
  source: string;
  correct: string;
  valid: string[];
  prefix: string[];
  firstError: string;
  final: string;
  cause: string | null;
}

function signed(n: number) {
  return n < 0 ? `- ${-n}` : `+ ${n}`;
}
function fraction(a: number, b: number) {
  if (!b) throw new Error("Invalid fixture");
  if (b < 0) return fraction(-a, -b);
  let p = Math.abs(a),
    q = b;
  while (q) [p, q] = [q, p % q];
  return b === p ? String(a / p) : `${a / p}/${b / p}`;
}

function random(seed: number) {
  let state = seed >>> 0;
  return (size: number) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * size) + 1;
  };
}
type Sample = ReturnType<typeof random>;

function parameters(draw: Sample) {
  const sign = () => (draw(2) === 1 ? 1 : -1);
  const a = (draw(8) + 1) * sign(),
    b = draw(7) + 1,
    c = draw(12) * sign();
  const d = draw(11) * sign(),
    e = draw(9) * sign(),
    x = draw(14) * sign();
  const slope = a * b,
    offset = a * c + d,
    net = slope - e,
    right = net * x + offset;
  return { a, b, c, d, e, x, slope, offset, net, right };
}
type Numbers = ReturnType<typeof parameters>;

function attempts({ a, c, d, e, x, slope, offset, net, right }: Numbers) {
  const expanded = `${slope}x ${signed(offset)} = ${e}x ${signed(right)}`;
  const collect = `${net}x ${signed(offset)} = ${right}`;
  const isolated = `${net}x = ${right - offset}`;
  const valid = [expanded, collect, isolated];
  const fault = (cause: string | null, steps: number, firstError: string, final: string) => ({
    cause,
    prefix: valid.slice(0, steps),
    firstError,
    final,
    valid,
  });
  return [
    fault(
      "partial-distribution",
      0,
      `${slope}x ${signed(c)} ${signed(d)} = ${e}x ${signed(right)}`,
      fraction(right - c - d, net),
    ),
    fault(
      "distribution-sign",
      0,
      `${slope}x ${signed(-a * c)} ${signed(d)} = ${e}x ${signed(right)}`,
      fraction(right + a * c - d, net),
    ),
    fault(
      "lose-term",
      1,
      `${slope}x ${signed(offset)} = ${right}`,
      fraction(right - offset, slope),
    ),
    fault("same-sign", 2, `${net}x = ${right + offset}`, fraction(right + offset, net)),
    fault("stop", 3, `x = ${right - offset}`, String(right - offset)),
    fault("invert", 3, `x = ${net}/${right - offset}`, fraction(net, right - offset)),
    fault("multiply-factor", 3, `x = ${right - offset} * ${net}`, String((right - offset) * net)),
    fault(
      "partial-division",
      1,
      `x ${signed(offset)} = (${e}/${slope})x + (${right}/${slope})`,
      fraction(right - slope * offset, net),
    ),
    // A slip outside the rules. Its answer may coincide with a different error.
    fault(null, 2, `${net}x = ${right - offset + 17}`, fraction(right - offset + 17, net)),
    // A second mistake hides the first. Answer-only grading will pass.
    fault(null, 1, `${net + 2}x ${signed(offset)} = ${right}`, String(x)),
  ];
}

function algebra(draw: Sample, index: number): Challenge | null {
  const p = parameters(draw);
  const { a, b, c, d, e, x, offset, net, right } = p;
  if (!offset || !right || Math.abs(net) <= 2 || Math.abs(x) === 1) return null;
  const attempt = attempts(p)[index];
  if (!attempt) return null;
  const source = `${a}(${b}x ${signed(c)}) ${signed(d)} = ${e}x ${signed(right)}`;
  return { ...attempt, source, correct: String(x) };
}

function nested(draw: Sample): Challenge | null {
  const a = draw(8),
    b = draw(10) + a,
    c = draw(9),
    d = draw(12) + c;
  if (b === d || a * d === b * c) return null;
  const k = draw(11) + 1,
    m = draw(25);
  const source = `${k} * (${a}/${b} + ${c}/${d}) - ${m}`;
  const correct = fraction(k * (a * d + b * c) - m * b * d, b * d);
  const final = fraction(k * (a + c) - m * (b + d), b + d);
  const valid = [`${k} * (${a * d}/${b * d} + ${b * c}/${b * d}) - ${m}`];
  return {
    source,
    valid,
    correct,
    prefix: [],
    firstError: `${k} * ((${a}+${c})/(${b}+${d})) - ${m}`,
    final,
    cause: "combine-both",
  };
}

export function* challenges(n: number, seed: number) {
  const draw = random(seed);
  const sources = new Set<string>();
  for (let attempts = 0; sources.size < n; attempts++) {
    if (attempts > n * 30) throw new Error("Requested too many distinct transcripts");
    const group = sources.size % 11;
    const sample = group === 10 ? nested(draw) : algebra(draw, group);
    if (!sample || sources.has(sample.source)) continue;
    sources.add(sample.source);
    yield sample;
  }
}
