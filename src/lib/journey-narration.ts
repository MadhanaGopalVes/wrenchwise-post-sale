import type { JourneySnapshot } from "./journey-playground";
import { dialogueForJourneyStage } from "./journey-dialogue.ts";

export type JourneyNarration = {
  heading: string;
  caption: string;
  speech: string;
};

/** Keeps the visual guide moving if a device speech event is interrupted. */
export function narrationDwellMs(speech: string) {
  const wordCount = speech.trim() ? speech.trim().split(/\s+/).length : 0;
  return Math.max(8000, Math.min(22000, wordCount * 540 + 3200));
}

export function narrationForJourney(snapshot: JourneySnapshot, guided: boolean): JourneyNarration {
  const dialogue = dialogueForJourneyStage(snapshot.stage);
  const base: JourneyNarration = { heading: dialogue.heading, caption: dialogue.caption, speech: dialogue.speech };
  if (guided) return base;
  if (!snapshot.attention) return { ...base, speech: `${base.speech} ${snapshot.nextAction}` };
  return {
    heading: snapshot.attention,
    caption: `${snapshot.attention}. ${snapshot.nextAction}`,
    speech: `Attention needed: ${snapshot.attention}. ${snapshot.nextAction}`,
  };
}
