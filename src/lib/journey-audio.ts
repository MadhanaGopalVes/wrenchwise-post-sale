export type NarrationAudioResult =
  | { mode: "cloud"; audioUrl: string }
  | { mode: "browser"; reason: string };

/** Client-side boundary for a future backend-only cloud voice provider. */
export async function requestNarrationAudio(input: { text: string; language: string; speed: number }): Promise<NarrationAudioResult> {
  try {
    const response = await fetch("/api/journey/narration", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) return { mode: "browser", reason: "Cloud narration is unavailable; using this device voice instead." };
    const result = await response.json() as NarrationAudioResult;
    return result.mode === "cloud" && typeof result.audioUrl === "string"
      ? result
      : { mode: "browser", reason: "Cloud narration is not configured; using this device voice instead." };
  } catch {
    return { mode: "browser", reason: "Cloud narration could not be reached; using this device voice instead." };
  }
}
