import { reductions } from "./calculator.ts";
import type { Problem } from "./diagnosis.ts";
import { type Board, box, caption, controls, shape } from "./drawing.ts";
import { change } from "./expression.ts";
import { readExpression } from "./syntax.ts";
import { button, el, math } from "./ui.ts";

const ink = "#332e64",
  purple = "#7666ed",
  gold = "#ffc34e",
  white = "#fff";
function strip(
  svg: SVGSVGElement,
  y: number,
  count: number,
  max: number,
  divisions: number,
  color: string,
) {
  const w = 314;
  box(svg, 43, y, w, 36, 4, white);
  box(svg, 43, y, (w * count) / max, 36, 4, color);
  for (let i = 1; i < divisions; i++) {
    const x = 43 + (i * w) / divisions;
    shape(svg, "path", { d: `M${x} ${y}v36`, stroke: ink, "stroke-width": 1.5 });
  }
  const outline = box(svg, 43, y, w, 36, 4, "none");
  outline.setAttribute("stroke", ink);
  outline.setAttribute("stroke-width", "2");
}

function bars(board: Board, a: number, b: number, c: number, d: number, add: boolean) {
  const { svg, root, read, description } = board;
  let common = b;
  while (common % d) common += b;
  const draw = (split: boolean) => {
    const m = split ? common : b;
    const n = split ? common : d;
    const first = `${(a * m) / b}/${m}`,
      second = `${(c * n) / d}/${n}`;
    svg.replaceChildren();
    caption(svg, 200, 41, first);
    strip(svg, 56, a, b, m, purple);
    caption(svg, 200, 153, second);
    strip(svg, 168, c, d, n, gold);
    read.replaceChildren(math(first), add ? "+" : "−", math(second));
    description.textContent = split
      ? `The strips now have equal-size pieces. ${add ? "Add" : "Subtract"} the counts and keep the unit 1/${common}.`
      : "The strips are the same length. How could you cut them so the pieces match?";
  };
  let split = false;
  const toggle = button(
    "Match piece sizes",
    () => {
      split = !split;
      if (split) board.help();
      draw(split);
      toggle.textContent = split ? "Use original pieces" : "Match piece sizes";
    },
    "test",
  );
  draw(false);
  root.append(toggle);
}

function cellColor(column: boolean, row: boolean) {
  if (column) return row ? ink : purple;
  return row ? gold : white;
}

function multiply(board: Board, a: number, b: number, c: number, d: number) {
  const { svg, root, read, description } = board;
  const w = 192 / b,
    h = 192 / d;
  const draw = (overlap: boolean) => {
    svg.replaceChildren();
    for (let i = 0; i < b; i++)
      for (let j = 0; j < d; j++) {
        const color = cellColor(i < a, j < c && overlap);
        const cell = box(svg, 104 + i * w, 24 + j * h, w, h, 0, color);
        cell.setAttribute("stroke", ink);
      }
    if (overlap) board.help();
    read.replaceChildren(math(`${a}/${b}`), "×", math(`${c}/${d}`));
    description.textContent = overlap
      ? "The dark area is where the two shares overlap. Count the dark cells out of the whole grid."
      : `The purple columns cover ${a}/${b} of the square. What happens when you take ${c}/${d} of them?`;
  };
  let overlap = false;
  draw(false);
  const toggle = button(
    "Show the overlap",
    () => {
      overlap = !overlap;
      draw(overlap);
      toggle.textContent = overlap ? "Hide the overlap" : "Show the overlap";
    },
    "test",
  );
  root.append(toggle);
}

function divide(board: Board, a: number, b: number, c: number, d: number) {
  const { svg, read, description, root } = board;
  caption(svg, 200, 46, "Amount");
  strip(svg, 60, a, b, b, purple);
  caption(svg, 200, 150, "One group");
  strip(svg, 164, c, d, d, gold);
  read.replaceChildren(math(`${a}/${b}`), "÷", math(`${c}/${d}`));
  description.textContent =
    "How many gold lengths fit inside the purple one? A partial group counts too.";
  const marker = shape(svg, "g", {});
  controls(root, "number of groups", 0, Math.ceil((a * d) / (b * c)), 0, (n) => {
    board.help();
    marker.replaceChildren();
    const end = 43 + 314 * Math.min(1, (n * c) / d);
    if (n)
      shape(marker, "path", {
        d: `M43 107 H${end} v-9`,
        fill: "none",
        stroke: "#955000",
        "stroke-width": 4,
      });
    read.textContent = `${n} × ${c}/${d} ${n * c * b === a * d ? "=" : n * c * b > a * d ? ">" : "<"} ${a}/${b}`;
    description.textContent =
      n * c * b === a * d
        ? "The groups fit exactly."
        : n * c * b > a * d
          ? "That many groups exceed the amount."
          : "There is still room in the purple strip.";
  });
}

function percents(board: Board, p: number, n: number) {
  const { svg, root, read, description } = board;
  const cells = Array.from({ length: 100 }, (_, i) =>
    box(svg, 91 + (i % 10) * 22, 12 + Math.floor(i / 10) * 22, 19, 19, 3, white),
  );
  const draw = (value: number) => {
    cells.forEach((cell, i) => {
      cell.setAttribute("fill", i < value ? purple : white);
    });
    read.textContent = `${value} of 100 cells`;
    description.textContent = `All 100 squares together represent ${n}. How much does one square represent? You need ${p} of them.`;
  };
  draw(p);
  controls(root, "shaded squares", 0, 100, p, (v) => {
    board.help();
    draw(v);
  });
}

function order(board: Board, a: number, b: number, c: number, d: number) {
  const { svg, read, root, description } = board;
  const values = [a, b, c, d];
  const ops = ["+", "×", "−"];
  const choices = el("div", "", "options");
  const draw = (selected: number) => {
    svg.replaceChildren();
    if (selected >= 0) {
      box(svg, 28 + selected * 93, 85, 157, 70, 11, selected === 1 ? "#c7f3d5" : "#ffe1b5");
      board.help();
    }
    values.forEach((n, i) => {
      const x = 60 + 93 * i;
      caption(svg, x, 126, String(n));
      if (i !== 3) caption(svg, x + 46, 126, ops[i] ?? "");
    });
    read.textContent =
      selected < 0
        ? "Which operation comes first?"
        : selected === 1
          ? "Multiply first"
          : "Check the order";
    description.textContent =
      selected === 1
        ? "Replace the two factors with their product. Keep both outer terms."
        : "Choose the operation you would do first. Parentheses would change the order.";
  };
  ops.forEach((op, i) => {
    const choice = button(op, () => {
      draw(i);
      for (const btn of choices.children) btn.setAttribute("aria-pressed", String(btn === choice));
    });
    choices.append(choice);
  });
  root.append(choices);
  draw(-1);
}

function computation({ svg, read, root, description, help }: Board, p: Problem) {
  const tree = readExpression(p.expression);
  const options = reductions(tree);
  const figure = svg.parentElement;
  if (figure) figure.hidden = true;
  read.textContent = "Which part can you simplify first?";
  description.textContent =
    "Select a part to work out its value. Keep the rest of the expression the same.";
  for (const node of options) {
    const choose = button(
      "",
      () => {
        help();
        read.replaceChildren(math(node.text), "=", math(change(node.value)));
      },
      "test",
    );
    choose.append(math(node.text));
    root.append(choose);
  }
  if (!options.length) {
    read.textContent = "Look for the innermost parentheses.";
    description.textContent = "Work from the inside out, checking the sign of each term.";
  }
}

export function drawNumbers(board: Board, p: Problem) {
  const text = p.expression.replaceAll(/\s/gu, "");
  const [a = 0, b = 1, c = 0, d = 1] = text.match(/\d+/gu)?.map(Number) ?? [];
  if (/^\d{1,3}%of\d+$/u.test(text) && a <= 100) return percents(board, a, b);
  if (/^\d{1,3}\+\d{1,3}×\d{1,3}−\d{1,3}$/u.test(text)) return order(board, a, b, c, d);
  if (!/^\d+\/\d+[+×÷−]\d+\/\d+$/u.test(text) || a >= b || c >= d || b > 12 || d > 12 || !c)
    return computation(board, p);
  if (text.includes("×")) return multiply(board, a, b, c, d);
  if (text.includes("÷")) return divide(board, a, b, c, d);
  bars(board, a, b, c, d, text.includes("+"));
}
