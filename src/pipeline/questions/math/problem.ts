export function signed(b: number) {
  return b < 0 ? `− ${-b}` : `+ ${b}`;
}
