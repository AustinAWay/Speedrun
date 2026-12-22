import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Track } from "./generate.ts";

function source(file: string) {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}

async function javascript() {
  const { build } = await import("rolldown");
  const bundle = await build({
    input: fileURLToPath(new URL("player.ts", import.meta.url)),
    write: false,
    platform: "browser",
    output: { format: "iife", minify: true },
  });
  const chunk = bundle.output[0];
  if (bundle.output.length !== 1 || chunk?.type !== "chunk")
    throw new Error("Expected one offline player script");
  return chunk.code.replaceAll(/<\/script/giu, "<\\/script");
}

export async function mathPage(tracks: Track[], demo = false) {
  if (!tracks.length || tracks.some((t) => !t.problems.length))
    throw new Error("No math exercises");
  // Ship only mathematical prompts and screened probe inputs. The same
  // compiler builds diagnoses on the device for these and for fresh input.
  const data = tracks.map(({ skill, title, problems }) => ({
    skill,
    title,
    problems: problems.map(({ expression, probeSources }) => ({ expression, probeSources })),
  }));
  const key =
    "speedrun.math.2." +
    createHash("sha256")
      .update(JSON.stringify([demo, tracks]))
      .digest("hex")
      .slice(0, 24);
  const js = await javascript();
  const css = ["page", "notebook", "model", "trace", "mobile"]
    .map((name) => source(`${name}.css`))
    .join("\n");
  const payload = JSON.stringify({ tracks: data, key, demo }).replaceAll("<", "\\u003c");
  return source("page.html")
    .replace("/*STYLE*/", () => css)
    .replace("/*PLAYER*/", () => js)
    .replace('"__DATA__"', () => payload);
}
