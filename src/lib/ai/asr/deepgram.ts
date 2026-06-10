import type { AsrProvider, AsrResult, AsrWord } from "./provider";

interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  punctuated_word?: string;
}

/**
 * Deepgram via raw REST — URL ingestion means audio/video bytes never pass
 * through our serverless function. Deepgram extracts the audio track from
 * video containers (mp4/webm verified; mov should be validated in staging).
 */
export const deepgramAsr: AsrProvider = {
  name: "deepgram",
  async transcribeUrl(url, opts) {
    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) throw new Error("缺少 DEEPGRAM_API_KEY");

    const params = new URLSearchParams({
      model: process.env.DEEPGRAM_MODEL ?? "nova-2",
      smart_format: "true",
      punctuate: "true",
      language: opts.language.split("-")[0] || "en",
    });

    const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ url }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Deepgram 转写失败 (${res.status}): ${body.slice(0, 500)}`);
    }

    const data = (await res.json()) as {
      metadata?: { duration?: number };
      results?: {
        channels?: Array<{
          alternatives?: Array<{
            transcript?: string;
            confidence?: number;
            words?: DeepgramWord[];
          }>;
        }>;
      };
    };

    const alt = data.results?.channels?.[0]?.alternatives?.[0];
    const words: AsrWord[] = (alt?.words ?? []).map((w) => ({
      word: w.punctuated_word ?? w.word,
      start: w.start,
      end: w.end,
      confidence: w.confidence,
    }));
    const avgConfidence =
      words.length > 0
        ? words.reduce((s, w) => s + w.confidence, 0) / words.length
        : alt?.confidence ?? null;

    const result: AsrResult = {
      transcript: alt?.transcript ?? "",
      words,
      durationSec: data.metadata?.duration ?? null,
      avgConfidence,
      provider: "deepgram",
    };
    return result;
  },
};
