import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { claudeHost, env } from "../../../src/framework/env.ts";
import { requireGrokKey } from "../../../src/framework/grok-api.ts";
import { atomDeps } from "../../../src/pipeline/atoms/deps.ts";
import {
  parseEmbeddingRecording,
  savedEmbeddingsFirst,
} from "../../../src/pipeline/model/embeddings-recording.ts";
import type { WebSearch } from "../../../src/pipeline/model/stand-ins/search.ts";
import { GROK_CHOICE } from "../../../src/pipeline/models.ts";
import { savedWeb } from "../../../src/pipeline/research/fixtures/capture-cache.ts";
import { recordedWeb } from "../../../src/pipeline/research/fixtures/web.ts";
import type { ResearchDeps } from "../../../src/pipeline/research/session.ts";
import { readJsonFile } from "../../../src/pipeline/run/json-file.ts";
import type { ToolLayer } from "../../../src/pipeline/tools/layer.ts";
import { EMBEDDING_MODEL } from "../../../src/server/providers/grok-services.ts";
import {
  chooseModelDriver,
  modelSettingsFrom,
} from "../../../src/server/providers/model-source.ts";
import { goalDeps } from "../goal-run.ts";
import type { ProductionArgs } from "./args.ts";
import { sessionSource } from "./recipe.ts";
import { sessionWriter } from "./session.ts";
import type { Attempt } from "./workspace.ts";

function playback(dir: string) {
  const settings = modelSettingsFrom(env, claudeHost, undefined);
  const driver = chooseModelDriver({
    ...settings,
    driver: "recorded",
    recordingPath: join(dir, "model.recording.json"),
    content: false,
  })();
  const label = join(dir, "recording.json");
  const meta = existsSync(label) ? readJsonFile(label) : null;
  const grok = meta && typeof meta === "object" && "driver" in meta && meta.driver === "grok";
  const models = atomDeps(driver, {}, grok ? GROK_CHOICE : undefined);
  const recording = savedWeb(join(dir, "web.recording.json"));
  const web = recordedWeb(recording);
  const embeddings = join(dir, "embeddings.recording.json");
  const embedder = existsSync(embeddings)
    ? savedEmbeddingsFirst(parseEmbeddingRecording(readFileSync(embeddings, "utf8")), null)
    : models.embedder;
  const deps: ResearchDeps = { ...models, embedder, search: web.search, readPage: web.readPage };
  return { driver, deps, save: () => undefined, webRecording: () => recording };
}

function live(args: ProductionArgs, run: Attempt) {
  if (env.MODEL_DRIVER === "recorded" || env.FAKE_PROVIDER_PROFILE === "content")
    throw new Error(
      "Live production needs an enabled model driver. Supply --replay <directory> for local recordings.",
    );
  if (args.builtInVoice === "grok") {
    if (env.MODEL_DRIVER === "subscription-dev")
      throw new Error("--voice grok requires MODEL_DRIVER=grok or gateway");
    requireGrokKey(env.XAI_API_KEY);
  }
  const dir = join(run.dir, "recordings");
  const result = goalDeps(dir, args.input.goal ?? "", run.output.log, args.depth.prerequisites);
  return {
    ...result,
    save: () => {
      result.save();
      run.include("recordings");
    },
  };
}

export function productionProviders(args: ProductionArgs, run: Attempt) {
  const source = args.replay ? playback(args.replay) : live(args, run);
  const base = source.deps.layer;
  // Grok's search is billed as one Responses call on the original model layer.
  const search: WebSearch = (query, record) =>
    source.deps.search(query, (event) => {
      run.record(event);
      return record?.(event);
    });
  const layer: ToolLayer = {
    driver: base.driver,
    breakerState: base.breakerState,
    gate: base.gate,
    call: (call, send, record) =>
      base.call(call, send, (event) => {
        run.record(event);
        return record(event);
      }),
  };
  run.output.log(`providers: ${args.replay ? "offline replay" : source.driver.driver}`);
  const recordedSession = !!args.replay && sessionSource(args);
  run.output.write("provider.json", {
    driver: source.driver.driver,
    ...(recordedSession && { recordedSource: "session" }),
    mode: args.replay ? "replay" : "live",
    ...(source.deps.choice === GROK_CHOICE && {
      writer: GROK_CHOICE.scriptWriter.model,
      reviewer: GROK_CHOICE.scriptAccuracyJudge.model,
      review: "same provider, different models",
      embeddings: EMBEDDING_MODEL,
    }),
    standIn:
      source.driver.driver !== "grok" &&
      (source.driver.driver !== "gateway" || env.AI_GATEWAY_BASE_URL !== undefined),
  });
  return {
    ...source,
    deps: { ...source.deps, layer, ...(base.driver === "grok" && { search }) },
    ...(recordedSession && { writer: sessionWriter(source.deps) }),
  };
}
