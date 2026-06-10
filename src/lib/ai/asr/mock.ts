import type { AsrProvider } from "./provider";

/** MOCK_AI=1 — full pipeline regression without any API keys. */
export const mockAsr: AsrProvider = {
  name: "mock",
  async transcribeUrl() {
    const text =
      "My favorite season is autumn because the weather is cool and the leaves turn beautiful colors. " +
      "I like to walk in the park with my friends and take photos. " +
      "Sometimes we have a picnic and talk about school.";
    const words = text.split(" ").map((word, i) => ({
      word,
      start: i * 0.45,
      end: i * 0.45 + 0.4,
      confidence: 0.95,
    }));
    return {
      transcript: text,
      words,
      durationSec: words.length * 0.45,
      avgConfidence: 0.95,
      provider: "mock",
    };
  },
};
