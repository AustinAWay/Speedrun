import { existsSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { z } from "zod";
import type { GrokApi } from "../../framework/grok-api.ts";
import { pricedModel } from "../../pipeline/llm/pricing-table.ts";
import type { ImageMaker } from "../../pipeline/model/stand-ins/images.ts";
import type { MeteredEmbedder } from "../../pipeline/tools/services.ts";

export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
const files = [
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_quantized.onnx",
];

async function loadEncoder() {
  const { pipeline } = await import("@huggingface/transformers");
  const cache = resolve(".storage/models");
  // A model ID probes the Hub even on a cache hit. A directory stays fully offline.
  const dir = resolve(cache, EMBEDDING_MODEL, revision);
  const cached = files.every((file) => existsSync(resolve(dir, file)));
  return pipeline("feature-extraction", cached ? dir : EMBEDDING_MODEL, {
    revision,
    cache_dir: cache,
    local_files_only: cached,
    dtype: "q8",
  });
}

// Keep source text on this machine. Only the public model files are downloaded.
export function localEmbedder(): MeteredEmbedder {
  let encoder: ReturnType<typeof loadEncoder> | undefined;
  return async (texts) => {
    const vectors: number[][] = [];
    if (!texts.length) return { vectors, inputTokens: 0 };
    encoder ??= loadEncoder();
    const run = await encoder;
    for (let i = 0; i < texts.length; i += 8) {
      const batch = texts.slice(i, i + 8);
      const output = await run([...batch], { pooling: "mean", normalize: true });
      const [rows, width] = output.dims;
      if (rows !== batch.length || width !== 384 || !(output.data instanceof Float32Array))
        throw new Error("Invalid MiniLM embeddings");
      for (let row = 0; row < rows; row++)
        vectors.push(Array.from(output.data.subarray(row * width, (row + 1) * width)));
    }
    return { vectors, inputTokens: 0 };
  };
}

const images = z.object({ data: z.tuple([z.object({ b64_json: z.base64().min(1) })]) });

export function grokImageMaker(send: GrokApi): ImageMaker {
  return async ({ prompt, width, height }) => {
    const result = await send("/v1/images/generations", {
      model: pricedModel.grokImage.slice("xai/".length),
      prompt,
      n: 1,
      aspect_ratio: "3:2",
      response_format: "b64_json",
    });
    const parsed = images.safeParse(result);
    if (!parsed.success) throw new Error("Grok returned no image");
    const bytes = await sharp(Buffer.from(parsed.data.data[0].b64_json, "base64"))
      .resize(width, height)
      .png()
      .toBuffer();
    return { mediaType: "image/png", bytes, width, height };
  };
}
