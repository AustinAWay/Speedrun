import { type Problem, parseAnswer, reduce } from "./diagnosis.ts";
import { type Board, box, caption, controls, ns, shape } from "./drawing.ts";
import { approximate, change, equation, substitute } from "./expression.ts";
import { drawNumbers } from "./number-model.ts";
import { el, math, row } from "./ui.ts";

function weight(
  g: SVGElement,
  x: number,
  y: number,
  w: number,
  label: string,
  fill: string,
  tone: string,
) {
  box(g, x, y + 4, w, 36, 9, tone === "#28225f" ? "#302986" : "#29264d");
  const face = box(g, x, y, w, 36, 9, fill);
  face.setAttribute("stroke", tone);
  face.setAttribute("stroke-width", "1.6");
  shape(g, "path", {
    d: `M ${x + 7} ${y + 5} h ${w - 14}`,
    stroke: "#ffffff70",
    "stroke-width": 2.8,
    "stroke-linecap": "round",
  });
  return caption(g, x + w / 2, y + 25, label, fill === "#6557e9" ? "light math-text" : "");
}

function labels(text: string) {
  const q = equation(text);
  return [q.left, q.right].map((line) => {
    if (!line.a) return [change(line)];
    const a = reduce(line.a, line.d),
      b = reduce(line.b, line.d);
    const terms = a === "2" ? ["x", "x"] : [change({ ...line, b: 0n })];
    if (line.b) terms.push(b.startsWith("-") ? `−${b.slice(1)}` : `+${b}`);
    return terms;
  });
}
function pan(g: SVGElement, x: number, units: string[]) {
  const tray = shape(g, "g", { class: "tray" });
  const dark = "#2d294e";
  shape(tray, "path", {
    d: `M${x - 73} 182 L${x} 64 L${x + 73} 182`,
    stroke: dark,
    "stroke-width": 2.6,
    fill: "none",
    "stroke-linejoin": "round",
  });
  const width = units.length === 1 ? 80 : units.length === 2 ? 54 : 40;
  const start = x - (width * units.length + 4 * (units.length - 1)) / 2;
  units.forEach((label, i) => {
    const variable = label.endsWith("x");
    const t = weight(
      tray,
      start + i * (width + 4),
      140,
      width,
      label,
      variable ? "#6557e9" : "#ffcc66",
      variable ? "#28225f" : dark,
    );
    if (label.length > 3) t.style.fontSize = "14px";
    if (label.length > 5) {
      t.setAttribute("textLength", String(width - 8));
      t.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  });
  shape(tray, "path", {
    d: `M${x - 82} 180 h164 q-9 17 -28 17 h-108 q-19 0 -28 -17Z`,
    fill: "#aaa9eb",
    stroke: dark,
    "stroke-width": 2,
  });
  box(tray, x - 83, 178, 166, 6, 3, dark);
  shape(tray, "circle", {
    cx: x,
    cy: 64,
    r: 5.5,
    fill: "#ffe49f",
    stroke: dark,
    "stroke-width": 2.5,
  });
  return tray;
}

function scale(svg: SVGSVGElement, p: Problem) {
  const dark = "#29264e";
  shape(svg, "ellipse", { cx: 200, cy: 223, rx: 152, ry: 8, fill: "#8d86cf35" });
  shape(svg, "path", {
    d: "M168 213 192 53Q200 36 208 53L232 213Z",
    fill: "#a59efa",
    stroke: dark,
    "stroke-width": 2.7,
  });
  shape(svg, "path", { d: "M203 74 219 213H203Z", fill: "#7064ca" });
  box(svg, 152, 210, 96, 12, 6, dark);
  const beam = shape(svg, "g", { class: "balance" });
  box(beam, 89, 57, 222, 14, 7, dark);
  box(beam, 92, 59, 216, 5, 2, "#524d89");
  shape(svg, "circle", {
    cx: 200,
    cy: 64,
    r: 14,
    fill: "#ffcf72",
    stroke: dark,
    "stroke-width": 3,
  });
  shape(svg, "circle", { cx: 200, cy: 64, r: 5, fill: dark });
  const trays = labels(p.expression).map((units, i) => pan(svg, i ? 300 : 100, units));
  return (diff: number) => {
    const degrees = diff === 0 ? 0 : -Math.sign(diff) * Math.min(12, 4 + Math.abs(diff) * 0.65);
    beam.style.transform = `rotate(${degrees}deg)`;
    const radians = (degrees * Math.PI) / 180;
    trays.forEach((tray, i) => {
      const dx = i ? 100 : -100;
      tray.style.transform = `translate(${dx * (Math.cos(radians) - 1)}px,${dx * Math.sin(radians)}px)`;
    });
  };
}

function balance(board: Board, p: Problem, guess: string | null, done: boolean) {
  const { root, svg, read, description, help } = board;
  const tilt = scale(svg, p);
  const [a, b] = p.expression.split("=");
  read.append(math(a ?? ""), "=", math(b ?? ""));
  description.textContent =
    "Move the slider to try integer values for x. The side with the larger total drops.";
  const display = (value: string) => {
    const { left, right } = substitute(p.expression, value);
    const equal = left === right;
    tilt(approximate(left) - approximate(right));
    read.className = equal ? "reading good" : "reading off";
    read.replaceChildren(math(`x = ${value}`), math(`${left} ${equal ? "=" : "≠"} ${right}`));
    description.textContent = equal
      ? "Both sides have the same value."
      : `The ${approximate(left) > approximate(right) ? "left" : "right"} side is larger. Try moving x to bring the beam level.`;
  };
  const answer = approximate(p.answer);
  const n = guess ? approximate(guess) : 0;
  const start = Math.abs(n) <= 10000 ? Math.round(n) : 0;
  const limit = Math.min(
    100000,
    Math.ceil(Math.max(12, Math.abs(start) + 1, Math.abs(answer) + 2)),
  );
  const valid = guess && parseAnswer(guess) !== null && guess.length <= 15;
  if (valid) display(guess);
  controls(
    root,
    "value of x",
    Math.min(-4, -Math.abs(start) - 1, -Math.ceil(Math.abs(answer)) - 2),
    limit,
    start,
    (v) => {
      if (!done) help();
      display(String(v));
    },
  );
}

export function illustration(
  root: HTMLElement,
  p: Problem,
  skill: string,
  guess: string | null,
  done: boolean,
  help: () => void,
) {
  const eq = p.ask === "Solve for x";
  const title = el("h2", eq ? "Balance scale" : skill);
  const figure = el("figure");
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 400 242");
  svg.setAttribute("class", "diagram");
  svg.setAttribute("aria-hidden", "true");
  figure.append(svg);
  const read = el("div", "", "reading");
  read.setAttribute("aria-live", "polite");
  const description = el("p");
  root.replaceChildren(row(title, el("span", "Explore", "tag")), figure, read);
  const board = { root, svg, read, description, help };
  if (eq) balance(board, p, guess, done);
  else drawNumbers(board, p);
  root.append(description);
}
