import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import type { Track } from "./generate.ts";

function source(file: string) {
  return readFileSync(new URL(file, import.meta.url), "utf8");
}

export function mathPage(tracks: Track[]) {
  if (!tracks.length || tracks.some((t) => !t.problems.length))
    throw new Error("No math exercises");
  const bundle = ["diagnosis.ts", "work.ts", "scratchpad.ts", "player.ts"]
    .map((file) =>
      stripTypeScriptTypes(source(file).replace(/^import .* from "\.\/diagnosis\.ts";$/mu, "")),
    )
    .join("\n");
  // The player only needs generated content. Keep the course's internal identifiers out.
  const data = tracks.map(({ skill, title, problems }) => ({ skill, title, problems }));
  return source("page.html")
    .replace("/*STYLE*/", () => source("page.css") + source("mobile.css"))
    .replace("/*PLAYER*/", () => bundle)
    .replace('"__DATA__"', () => JSON.stringify(data).replaceAll("<", "\\u003c"));
}
