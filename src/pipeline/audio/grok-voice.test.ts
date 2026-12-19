import { expect, it, vi } from "vitest";
import { SAMPLE_RATE } from "./cartesia.ts";
import { grokVoice, grokVoiceProfile } from "./grok-voice.ts";
import { rejectTake, scriptTokens } from "./take-check.ts";

const voice = grokVoiceProfile({});
const text = "Hi,\nÉva!";
function packet() {
  const wav = Buffer.alloc(44 + 2 * SAMPLE_RATE);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(2 * SAMPLE_RATE, 40);
  wav.writeInt16LE(-456, 44);
  return {
    audio: wav.toString("base64"),
    audio_timestamps: {
      graph_chars: [...text],
      graph_times: [...text].map((_, i) => [i / 10, (i + 1) / 10]),
    },
  };
}

it("sends the chosen voice and converts character spans into timed caption words", async () => {
  expect(voice.voiceId).toBe("eve");
  const send = vi.fn(async () => packet());
  const take = await grokVoice(text, grokVoiceProfile({ XAI_VOICE: " ara " }), send);
  expect(send).toHaveBeenCalledWith("/v1/tts", {
    voice_id: "ara",
    language: "en",
    text,
    with_timestamps: true,
    text_normalization: false,
    output_format: { codec: "wav", sample_rate: 44100 },
  });
  expect(take.words).toEqual(["Hi,", "Éva!"]);
  expect(take.starts).toEqual([0, 0.4]);
  expect(take.ends).toEqual([0.3, 0.8]);
  expect(take.durationSec).toBe(1);
  expect(Buffer.from(take.pcm).readInt16LE()).toBe(-456);
  expect(rejectTake(take, scriptTokens(text))).toBeNull();
});

it("rejects mismatched, missing, reversed or out-of-bounds timestamps", async () => {
  const bad = packet();
  const marks = bad.audio_timestamps;
  await expect(grokVoice("different", voice, async () => bad)).rejects.toThrow(/do not match/);
  marks.graph_times[4] = [0.5, 0.1];
  await expect(grokVoice(text, voice, async () => bad)).rejects.toThrow(/timing/);
  marks.graph_times[4] = [0.5, 10];
  await expect(grokVoice(text, voice, async () => bad)).rejects.toThrow(/timing/);
  marks.graph_times.pop();
  await expect(grokVoice(text, voice, async () => bad)).rejects.toThrow(/do not match/);
  await expect(grokVoice(text, voice, async () => ({ audio: bad.audio }))).rejects.toThrow(
    /timings/,
  );
});

it("rejects invalid requests before incurring charges", async () => {
  const send = vi.fn(async () => packet());
  for (const input of [" ", "a".repeat(60_001)])
    await expect(grokVoice(input, voice, send)).rejects.toThrow(/characters/);
  expect(send).not.toHaveBeenCalled();
});

it("rejects silence even when the provider supplies plausible character times", async () => {
  const empty = packet();
  const wav = Buffer.from(empty.audio, "base64");
  wav.fill(0, 44);
  empty.audio = wav.toString("base64");
  await expect(grokVoice(text, voice, async () => empty)).rejects.toThrow(/silent/);
});
