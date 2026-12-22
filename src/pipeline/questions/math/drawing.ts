import { button, el, row } from "./ui.ts";
export const ns = "http://www.w3.org/2000/svg";
export function shape<K extends keyof SVGElementTagNameMap>(
  parent: SVGElement,
  name: K,
  attrs: Record<string, string | number>,
) {
  const node = document.createElementNS(ns, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  parent.append(node);
  return node;
}
export function caption(g: SVGElement, x: number, y: number, text: string, style = "") {
  const n = shape(g, "text", { x, y, "text-anchor": "middle", class: style });
  n.textContent = text;
  return n;
}
export function box(
  g: SVGElement,
  x: number,
  y: number,
  width: number,
  height: number,
  r: number,
  fill: string,
) {
  return shape(g, "rect", { x, y, width, height, rx: r, fill });
}
export function controls(
  root: HTMLElement,
  label: string,
  min: number,
  max: number,
  start: number,
  update: (n: number) => void,
) {
  const input = el("input");
  input.type = "range";
  input.min = String(min);
  input.max = String(max);
  input.value = String(start);
  input.setAttribute("aria-label", label);
  const down = button("−", () => {
    input.stepDown();
    draw();
  });
  const up = button("+", () => {
    input.stepUp();
    draw();
  });
  down.setAttribute("aria-label", `Decrease ${label}`);
  up.setAttribute("aria-label", `Increase ${label}`);
  function draw() {
    const n = Number(input.value);
    up.disabled = n >= max;
    down.disabled = n <= min;
    update(n);
  }
  input.oninput = draw;
  const meter = row(down, input, up);
  meter.classList.add("meter");
  root.append(meter);
  return draw;
}

export interface Board {
  root: HTMLElement;
  svg: SVGSVGElement;
  read: HTMLElement;
  description: HTMLElement;
  help: () => void;
}
