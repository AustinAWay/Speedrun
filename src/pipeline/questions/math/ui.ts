export function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", style = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.className = style;
  return node;
}

export function id(name: string) {
  const node = document.getElementById(name);
  if (!node) throw new Error(`Missing element ${name}`);
  return node;
}

export function button(label: string, click: () => void, style = "") {
  const b = el("button", label, style);
  b.type = "button";
  b.onclick = click;
  return b;
}

export function row(...children: (string | Node)[]) {
  const line = el("div", "", "row");
  line.append(...children);
  return line;
}

export function math(text: string) {
  const node = el("span", "", "math");
  const pieces = text
    .replaceAll("*", "×")
    .replaceAll("-", "−")
    .split(/(\d+\/\d+|x)/gu);
  for (const piece of pieces) {
    if (piece === "x") node.append(el("i", piece));
    else if (/^\d+\/\d+$/u.test(piece) && !text.includes("//")) {
      const [a, b] = piece.split("/");
      const fraction = el("span", "", "fraction");
      fraction.setAttribute("role", "math");
      fraction.setAttribute("aria-label", `${a} over ${b}`);
      fraction.append(el("span", a), el("span", b));
      node.append(fraction);
    } else node.append(piece);
  }
  return node;
}

export function icon(path: string) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  const d = document.createElementNS(ns, "path");
  d.setAttribute("d", path);
  svg.append(d);
  return svg;
}
export const tick = "m5 12 4 4L19 6";
export const edit = "M4 16 16 4l4 4L8 20H4v-4ZM14 6l4 4";
export const bulb = "M9 18h6m-5 3h4M9 15c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7Z";
export const arrow = "M4 12h16m-6-6 6 6-6 6";
