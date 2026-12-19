import { readFileSync } from "node:fs";
import { z } from "zod";
import type { GrokApi } from "../../framework/grok-api.ts";
import { pricedModel } from "../llm/pricing-table.ts";
import type { EnvVars } from "../run/env.ts";
import type { Transcript } from "../tools/services.ts";
import { type CartesiaTake, SAMPLE_RATE } from "./cartesia.ts";
import { wavSamples } from "./system-voice.ts";
import type { VoiceProfile } from "./voice-profile.ts";

export function grokVoiceProfile(env: EnvVars = process.env): VoiceProfile {
  return {
    provider: "grok",
    modelId: pricedModel.grokVoice,
    voiceId: env.XAI_VOICE?.trim() || "eve",
    language: "en",
    emotion: "",
  };
}

const time = z.number().nonnegative();
const speech = z.object({
  audio: z.base64().min(1),
  audio_timestamps: z.object({
    graph_chars: z.array(z.string().min(1)),
    graph_times: z.array(z.tuple([time, time])),
  }),
});

type Marks = z.infer<typeof speech>["audio_timestamps"];

function validateMarks(text: string, marks: Marks, duration: number) {
  const { graph_chars: chars, graph_times: times } = marks;
  if (chars.length !== times.length || chars.join("") !== text)
    throw new Error("Grok timestamps do not match the narration");
  if (times.some(([s, e]) => s > e || e > duration + 0.05))
    throw new Error("Invalid Grok character timing");
}

function timedWords(text: string, marks: Marks, duration: number) {
  validateMarks(text, marks, duration);
  const { graph_chars: chars, graph_times: times } = marks;
  const words: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];
  let newWord = true;
  for (const [i, char] of chars.entries()) {
    const pair = times[i];
    if (!pair) throw new Error(`Missing Grok timing at character ${i}`);
    if (/^\s+$/u.test(char)) {
      newWord = true;
      continue;
    }
    if (newWord) {
      if (pair[0] >= duration || pair[0] < (starts.at(-1) ?? 0))
        throw new Error("Grok word starts must be in order and inside the audio");
      words.push(char);
      starts.push(pair[0]);
      ends.push(pair[1]);
      newWord = false;
    } else {
      words[words.length - 1] += char;
      ends[ends.length - 1] = Math.max(ends.at(-1) ?? 0, pair[1]);
    }
  }
  return { words, starts, ends };
}

export async function grokVoice(
  text: string,
  voice: VoiceProfile,
  send: GrokApi,
): Promise<CartesiaTake> {
  if (!text.trim() || [...text].length > 60_000)
    throw new Error("Grok requires 1 to 60,000 characters");
  const reply = await send("/v1/tts", {
    text,
    voice_id: voice.voiceId,
    language: voice.language,
    output_format: { codec: "wav", sample_rate: SAMPLE_RATE },
    with_timestamps: true,
    text_normalization: false,
  });
  const parsed = speech.safeParse(reply);
  if (!parsed.success) throw new Error("Grok returned no usable audio and character timings");
  const samples = wavSamples(Buffer.from(parsed.data.audio, "base64"));
  if (!samples.some((sample) => sample !== 0)) throw new Error("Grok returned silent audio");
  const durationSec = samples.length / SAMPLE_RATE;
  const pcm = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  return { ...timedWords(text, parsed.data.audio_timestamps, durationSec), durationSec, pcm };
}

const transcript = z.object({
  duration: z.number().positive(),
  words: z.array(z.object({ text: z.string(), start: time, end: time })),
});

export async function grokTranscript(audioPath: string, send: GrokApi): Promise<Transcript> {
  const body = new FormData();
  body.append("model", pricedModel.grokTranscription.slice("xai/".length));
  body.append("language", "en");
  body.append("file", new Blob([readFileSync(audioPath)], { type: "audio/mpeg" }), "audio.mp3");
  const result = transcript.safeParse(await send("/v1/stt", body));
  if (!result.success) throw new Error("Invalid Grok transcript");
  const { duration, words } = result.data;
  return {
    durationSec: duration,
    words: words.map(({ text, start, end }) => {
      if (start > end || end > duration + 0.05) throw new Error("Invalid Grok word timing");
      return { word: text, start, end };
    }),
  };
}
