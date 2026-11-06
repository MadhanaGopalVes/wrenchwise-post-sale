import type { JourneySnapshot, JourneyStageIndex } from "./journey-playground";

export type JourneyNarration = {
  heading: string;
  caption: string;
  speech: string;
};

const guidedNarration: Record<JourneyStageIndex, JourneyNarration> = {
  0: { heading: "Sales handover", caption: "The learner begins when Sales records the agreed course, payment plan, and contact details.", speech: "Welcome. Sales has recorded the learner handover. Operations can now review the information." },
  1: { heading: "Onboarding queue", caption: "The learner waits safely in the Operations queue until the onboarding call is recorded.", speech: "The learner is now in the onboarding queue. An Operations teammate needs to make and record the first call." },
  2: { heading: "Operations call", caption: "The guide checks the handover, captures the call outcome, and records any follow-up needed.", speech: "This is the Operations call. Confirm the handover, record the outcome, and schedule a follow-up when the learner needs one." },
  3: { heading: "Learner ticket", caption: "Once the handover is complete, the permanent learner ticket becomes the single operational record.", speech: "The handover is complete. The permanent learner ticket is now the place to continue the learner journey." },
  4: { heading: "Training access", caption: "Operations confirms the batch and learning access without changing the learner's commercial agreement.", speech: "Next is training access. Confirm the learner's batch and make sure their learning access is ready." },
  5: { heading: "EMI collections", caption: "The agreed schedule stays fixed while verified payments are recorded against the learner's ledger.", speech: "This is EMI collections. Record only verified payments and use the learner's agreed schedule for follow-up." },
  6: { heading: "Journey complete", caption: "No immediate operational action is due; the learner ticket remains the durable record.", speech: "The learner has no current operational action due. Keep monitoring the permanent learner record for the next need." },
};

export function narrationForJourney(snapshot: JourneySnapshot, guided: boolean): JourneyNarration {
  const base = guidedNarration[snapshot.stage];
  if (guided) return base;
  if (!snapshot.attention) return { ...base, speech: `${base.speech} ${snapshot.nextAction}` };
  return {
    heading: snapshot.attention,
    caption: `${snapshot.attention}. ${snapshot.nextAction}`,
    speech: `Attention needed: ${snapshot.attention}. ${snapshot.nextAction}`,
  };
}
